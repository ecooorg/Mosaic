// Hand-off coding tasks: Mosaic writes the task package, the person writes the code in any tool.
// Reading a result back needs a GitHub repository connection, which this backend does not have.
import { buildTaskPackageFromBrief } from "../../server/briefWriter.ts";
import { CodeExecutorError, buildPackageMd, packageHash } from "../../server/codeExecutor.ts";

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const ok = (data, status = 200) => reply({ success: true, data }, status);
const fail = (status, error, code) => reply({ success: false, error, code }, status);
const text = (value, max) => String(value || "").trim().slice(0, max);

const view = (row) => ({
  id: row.id, taskId: row.task_id, status: row.status, delivery: null, branch: null, expectedBranch: "biforge/" + row.task_id,
  headSha: null, prNumber: null, prUrl: null, statusReason: row.status_reason || null, packageApprovedAt: row.package_approved_at || null,
  packageHash: row.package_hash, decision: null, decisionReason: null, reviewFindings: null, repairStopReasons: null, attempt: 1,
  repairOf: null, taskTitle: row.title, updatedAt: row.updated_at,
});

const GITHUB_ONLY = new Set(["result", "refresh", "commit-package"]);
const AFTER_DELIVERY = new Set(["review", "decide", "repair"]);

/** Returns a response for coding-task routes, or null when the path belongs to another handler. */
export async function handleDelivery(request, env, user, project, parts) {
  const method = request.method;
  const projectId = project.id;
  if (parts[1] === "code" && parts.length === 2 && method === "GET") {
    const result = await env.DB.prepare("SELECT * FROM project_code_tasks WHERE project_id=? AND owner_id=? ORDER BY created_at DESC LIMIT 200").bind(projectId, user.id).all();
    return ok((result.results || []).map(view));
  }
  if (parts[1] === "code" && parts[2] === "manual" && method === "POST") return createManual(request, env, user, project);
  if (parts[1] !== "tasks" || !parts[2]) return null;
  if (parts[3] === "gates") {
    // Checks are tied to a commit read from GitHub; without one there is nothing to show or to waive.
    if (parts.length === 4 && method === "GET") return ok({ commit: null, gates: null });
    return fail(409, "Checks appear after a pull request is linked, and GitHub is not connected.", "NO_HEAD");
  }
  if (parts[3] !== "code" || !parts[4]) return null;
  const row = await env.DB.prepare("SELECT * FROM project_code_tasks WHERE id=? AND task_id=? AND project_id=? AND owner_id=?").bind(parts[4], parts[2], projectId, user.id).first();
  if (!row) return fail(404, "Coding task not found.", "NOT_FOUND");
  const action = parts[5] || "";
  if (!action && method === "GET") return ok(view(row));
  if (action === "package" && method === "GET") return ok({ filename: "PACKAGE.md", text: row.package_md });
  if (action === "download" && method === "GET") {
    return new Response(row.package_md, { headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": 'attachment; filename="PACKAGE.md"', "cache-control": "no-store" } });
  }
  if (method !== "POST") return null;
  if (GITHUB_ONLY.has(action)) return fail(409, "GitHub is not connected, so results cannot be read or written.", "GITHUB_NOT_CONFIGURED");
  if (AFTER_DELIVERY.has(action)) return fail(409, "The result has not been delivered yet.", "NOT_DELIVERED");
  if (row.status !== "WAITING_HUMAN") return fail(409, "This task is closed for that action.", "CODE_TASK_CLOSED");
  const stamp = new Date().toISOString();
  if (action === "approve") {
    await env.DB.prepare("UPDATE project_code_tasks SET package_approved_at=?,updated_at=? WHERE id=? AND owner_id=?").bind(stamp, stamp, row.id, user.id).run();
    return ok(view({ ...row, package_approved_at: stamp, updated_at: stamp }));
  }
  if (action === "cancel") {
    const body = await request.json().catch(() => ({}));
    const reason = text(body.reason, 500) || "Closed by you";
    await env.DB.prepare("UPDATE project_code_tasks SET status='FAILED',status_reason=?,updated_at=? WHERE id=? AND owner_id=?").bind(reason, stamp, row.id, user.id).run();
    return ok(view({ ...row, status: "FAILED", status_reason: reason, updated_at: stamp }));
  }
  return null;
}

async function createManual(request, env, user, project) {
  const body = await request.json().catch(() => ({}));
  const goal = text(body.goal, 4000);
  if (!goal) return fail(400, "Describe what the code should do.", "VALIDATION");
  const passport = JSON.parse(project.project_json || "{}")?.passport;
  if (passport?.status !== "confirmed") return fail(409, "Confirm the project description before creating a coding task.", "PASSPORT_NOT_CONFIRMED");
  if (passport?.executor !== "manual") return fail(409, "Set «How code is written» to Manual in the project settings.", "EXECUTOR_MISMATCH");
  const key = text(body.idempotency_key, 200) || crypto.randomUUID();
  const existing = await env.DB.prepare("SELECT * FROM project_code_tasks WHERE project_id=? AND owner_id=? AND idempotency_key=?").bind(project.id, user.id, key).first();
  if (existing) return ok({ taskId: existing.task_id, codeTask: view(existing), created: false });
  const taskId = crypto.randomUUID();
  let pkg, packageMd;
  try {
    pkg = buildTaskPackageFromBrief({ taskId, projectId: project.id, goal, constraints: text(body.constraints, 4000) || undefined,
      acceptanceCriteria: text(body.acceptance_criteria, 4000) || undefined, allowedPaths: Array.isArray(body.allowed_paths) ? body.allowed_paths.map((p) => text(p, 300)) : undefined, sensitivity: "normal" });
    packageMd = buildPackageMd(taskId, pkg);
  } catch (error) {
    if (error instanceof CodeExecutorError) return fail(400, error.message, error.code);
    throw error;
  }
  const stamp = new Date().toISOString();
  const row = { id: crypto.randomUUID(), task_id: taskId, title: goal.slice(0, 200), status: "WAITING_HUMAN", package_hash: packageHash(pkg), package_md: packageMd, updated_at: stamp };
  await env.DB.prepare("INSERT INTO project_code_tasks(id,project_id,owner_id,task_id,idempotency_key,title,status,package_hash,package_md,created_at,updated_at) VALUES(?,?,?,?,?,?,'WAITING_HUMAN',?,?,?,?)")
    .bind(row.id, project.id, user.id, taskId, key, row.title, row.package_hash, packageMd, stamp, stamp).run();
  return ok({ taskId, codeTask: view(row), created: true }, 201);
}
