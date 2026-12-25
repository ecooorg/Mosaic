// Scheduled housekeeping and operator tools for the background queue.
// Every step is bounded, safe to repeat, and reports through the structured log instead of throwing.
const MINUTE = 60 * 1000;
const RUNNING_STALE_MS = 20 * MINUTE;
const QUEUED_STALE_MS = 30 * MINUTE;
const ORPHAN_MIN_AGE_MS = 24 * 60 * MINUTE;
const BATCH = 25;
const iso = (ms) => new Date(ms).toISOString();

/** Deletes sessions that have expired; they were only removed when their owner signed out. */
export async function purgeExpiredSessions(env, nowMs = Date.now()) {
  const res = await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(iso(nowMs)).run();
  return res?.meta?.changes || 0;
}

/**
 * Finds tasks and build jobs that stopped moving. A stuck RUNNING row goes back to QUEUED while it has attempts left,
 * otherwise it is failed with STUCK_TIMEOUT. A stuck QUEUED row only has its queue message sent again; the consumer ignores finished work,
 * so a second delivery cannot repeat it.
 */
export async function recoverStuckWork(env, nowMs = Date.now()) {
  const out = { requeued: 0, failed: 0, resent: 0 };
  if (!env.DB?.prepare) return out;
  const runningCutoff = iso(nowMs - RUNNING_STALE_MS), queuedCutoff = iso(nowMs - QUEUED_STALE_MS), stamp = iso(nowMs);
  const send = async (message) => { if (env.TASKS?.send) { await env.TASKS.send(message); return true; } return false; };
  const tasks = await env.DB.prepare("SELECT id,project_id,owner_id,state,attempt FROM project_tasks WHERE (state='RUNNING' AND updated_at<?) OR (state='QUEUED' AND updated_at<?) LIMIT ?").bind(runningCutoff, queuedCutoff, BATCH).all();
  for (const row of tasks.results || []) {
    if (row.state === "RUNNING" && Number(row.attempt) >= 3) {
      await env.DB.prepare("UPDATE project_tasks SET state='FAILED',version=version+1,updated_at=?,completed_at=?,blocked_reason='STUCK_TIMEOUT' WHERE id=? AND state='RUNNING'").bind(stamp, stamp, row.id).run();
      out.failed++; continue;
    }
    if (row.state === "RUNNING") await env.DB.prepare("UPDATE project_tasks SET state='QUEUED',version=version+1,updated_at=?,blocked_reason='Recovered after a stalled run' WHERE id=? AND state='RUNNING'").bind(stamp, row.id).run();
    else await env.DB.prepare("UPDATE project_tasks SET updated_at=? WHERE id=? AND state='QUEUED'").bind(stamp, row.id).run();
    if (await send({ type: "architect_task", taskId: row.id, projectId: row.project_id, ownerId: row.owner_id, requestId: "recovery-" + row.id })) { if (row.state === "RUNNING") out.requeued++; else out.resent++; }
  }
  const jobs = await env.DB.prepare("SELECT id,project_id,owner_id,status,attempt FROM project_build_jobs WHERE (status='running' AND updated_at<?) OR (status='queued' AND updated_at<?) LIMIT ?").bind(runningCutoff, queuedCutoff, BATCH).all();
  for (const row of jobs.results || []) {
    if (row.status === "running" && Number(row.attempt) >= 3) {
      await env.DB.prepare("UPDATE project_build_jobs SET status='failed',error_code='STUCK_TIMEOUT',note='The build stopped making progress.',updated_at=?,completed_at=? WHERE id=? AND status='running'").bind(stamp, stamp, row.id).run();
      out.failed++; continue;
    }
    if (row.status === "running") await env.DB.prepare("UPDATE project_build_jobs SET status='queued',updated_at=? WHERE id=? AND status='running'").bind(stamp, row.id).run();
    else await env.DB.prepare("UPDATE project_build_jobs SET updated_at=? WHERE id=? AND status='queued'").bind(stamp, row.id).run();
    if (await send({ type: "architect_code_build", jobId: row.id, projectId: row.project_id, ownerId: row.owner_id, requestId: "recovery-" + row.id })) { if (row.status === "running") out.requeued++; else out.resent++; }
  }
  return out;
}

/** Removes stored project files that no database row points to and that are old enough to rule out an upload still in progress. */
export async function sweepOrphanObjects(env, nowMs = Date.now()) {
  const out = { scanned: 0, deleted: 0 };
  if (!env.RESULTS?.list || !env.RESULTS?.delete || !env.DB?.prepare) return out;
  const listed = await env.RESULTS.list({ prefix: "project-artifacts/", limit: 200 });
  const old = (listed.objects || []).filter((object) => {
    out.scanned++;
    const uploaded = new Date(object.uploaded || 0).getTime();
    return uploaded && nowMs - uploaded >= ORPHAN_MIN_AGE_MS;
  });
  // Asked in groups: the column has no index, so one question per file read the whole table once for every file.
  for (let at = 0; at < old.length; at += 100) {
    const keys = old.slice(at, at + 100).map((object) => object.key);
    const found = await env.DB.prepare("SELECT object_key FROM project_artifacts WHERE object_key IN (" + keys.map(() => "?").join(",") + ")").bind(...keys).all();
    const known = new Set((found.results || []).map((row) => row.object_key));
    for (const key of keys) {
      if (known.has(key)) continue;
      await env.RESULTS.delete(key);
      out.deleted++;
    }
  }
  return out;
}

/** Counts and ages for the operator view; also logged by the schedule so a growing backlog is visible. */
export async function queueHealth(env, nowMs = Date.now()) {
  const age = (value) => (value ? Math.max(0, Math.round((nowMs - new Date(value).getTime()) / MINUTE)) : null);
  const taskStates = await env.DB.prepare("SELECT state, COUNT(*) AS n, MIN(updated_at) AS oldest FROM project_tasks WHERE state IN ('QUEUED','RUNNING','FAILED') GROUP BY state").all();
  const jobStates = await env.DB.prepare("SELECT status, COUNT(*) AS n, MIN(updated_at) AS oldest FROM project_build_jobs WHERE status IN ('queued','running','failed') GROUP BY status").all();
  const exhausted = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM project_tasks WHERE blocked_reason IN ('DELIVERY_EXHAUSTED','STUCK_TIMEOUT') AND updated_at>?) + (SELECT COUNT(*) FROM project_build_jobs WHERE error_code IN ('DELIVERY_EXHAUSTED','STUCK_TIMEOUT') AND updated_at>?) AS n").bind(iso(nowMs - 24 * 60 * MINUTE), iso(nowMs - 24 * 60 * MINUTE)).first();
  const rows = (list, key) => Object.fromEntries((list.results || []).map((r) => [r[key], { count: r.n, oldestMinutes: age(r.oldest) }]));
  return { tasks: rows(taskStates, "state"), builds: rows(jobStates, "status"), deadLetteredLast24h: Number(exhausted?.n || 0) };
}

/** Puts one failed task or build back on the queue. Only items that ended through queue exhaustion or a stall can be replayed. */
export async function replayFailed(env, kind, id, nowMs = Date.now()) {
  const stamp = iso(nowMs);
  if (!env.TASKS?.send) return { ok: false, code: "TASK_QUEUE_UNAVAILABLE" };
  if (kind === "task") {
    const row = await env.DB.prepare("SELECT id,project_id,owner_id FROM project_tasks WHERE id=? AND state='FAILED' AND blocked_reason IN ('DELIVERY_EXHAUSTED','STUCK_TIMEOUT')").bind(String(id)).first();
    if (!row) return { ok: false, code: "NOT_REPLAYABLE" };
    await env.DB.prepare("UPDATE project_tasks SET state='QUEUED',attempt=0,version=version+1,updated_at=?,completed_at=NULL,blocked_reason='Replayed by the operator' WHERE id=? AND state='FAILED'").bind(stamp, row.id).run();
    await env.TASKS.send({ type: "architect_task", taskId: row.id, projectId: row.project_id, ownerId: row.owner_id, requestId: "replay-" + row.id });
    return { ok: true };
  }
  if (kind === "build") {
    const row = await env.DB.prepare("SELECT id,project_id,owner_id FROM project_build_jobs WHERE id=? AND status='failed' AND error_code IN ('DELIVERY_EXHAUSTED','STUCK_TIMEOUT')").bind(String(id)).first();
    if (!row) return { ok: false, code: "NOT_REPLAYABLE" };
    await env.DB.prepare("UPDATE project_build_jobs SET status='queued',attempt=0,error_code=NULL,note='Replayed by the operator',updated_at=?,completed_at=NULL WHERE id=? AND status='failed'").bind(stamp, row.id).run();
    await env.TASKS.send({ type: "architect_code_build", jobId: row.id, projectId: row.project_id, ownerId: row.owner_id, requestId: "replay-" + row.id });
    return { ok: true };
  }
  return { ok: false, code: "UNKNOWN_KIND" };
}

export async function runMaintenance(env, log) {
  const report = {};
  for (const [name, step] of [["expiredSessions", purgeExpiredSessions], ["stuckWork", recoverStuckWork], ["orphanObjects", sweepOrphanObjects], ["queueHealth", queueHealth]]) {
    try { report[name] = await step(env); } catch (error) { report[name] = { error: String(error?.message || "FAILED").slice(0, 100) }; }
  }
  log("maintenance_completed", report);
  return report;
}
