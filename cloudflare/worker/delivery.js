// Hand-off coding tasks: Mosaic writes the task package, the person writes the code in any tool and returns a pull request,
// a branch or a diff. One repository can be connected through a GitHub App (CODE_APP_ID, CODE_APP_PRIVATE_KEY,
// CODE_REPOSITORY = "owner/name"). Writing to it also needs CODE_REPOSITORY_WRITE = "true". Nothing is ever merged.
import { buildTaskPackageFromBrief } from "../../server/briefWriter.ts";
import { CodeExecutorError, applyFileDiff, buildPackageMd, countChanges, packageHash, parseUnifiedDiff, validateChangeSet } from "../../server/codeExecutor.ts";
import {
  GATE_RULES_VERSION, evaluateAll, evaluateTestIntegrity, gateForCheckName, isCommitSha, isGateName, releaseManifest, statusFromCheckRun,
} from "../../server/gateEngine.ts";
import {
  commitChangesToBranch, commitTaskPackage, compareToBase, createGitHubAppJwt, findPullRequestByBranch, listCheckRuns, openPullRequest,
  readBranchHead, readPullRequest, readTextFile, taskBranchName,
} from "../../server/githubIntegration.ts";
import { buildReviewFindings } from "../../server/reviewer.ts";
import { buildDiagnosticReport, buildRepairPrompt, classifyFailure, evaluateRepairStop } from "../../server/repairLoop.ts";

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const ok = (data, status = 200, extra = {}) => reply({ success: true, data, ...extra }, status);
const fail = (status, error, code) => reply({ success: false, error, code }, status);
const text = (value, max) => String(value || "").trim().slice(0, max);
const parse = (value, fallback) => { try { return JSON.parse(value) ?? fallback; } catch { return fallback; } };
const now = () => new Date().toISOString();

class Refusal extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const refuse = (status, code, message) => { throw new Refusal(status, code, message); };

export const repositoryCapabilities = (env) => {
  const read = Boolean(repositoryName(env) && env.CODE_APP_ID && env.CODE_APP_PRIVATE_KEY);
  return { manualDelivery: { githubRead: read }, githubWrite: read && env.CODE_REPOSITORY_WRITE === "true" };
};
function repositoryName(env) {
  const match = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(String(env.CODE_REPOSITORY || "").trim());
  return match ? { owner: match[1], repository: match[2] } : null;
}

/** The connected repository, or a refusal naming what is missing. The installation is looked up, so it needs no setting. */
async function connection(env, fetcher) {
  if (!repositoryCapabilities(env).manualDelivery.githubRead) refuse(409, "GITHUB_NOT_CONFIGURED", "GitHub is not connected, so results cannot be read or written.");
  const { owner, repository } = repositoryName(env);
  const appId = String(env.CODE_APP_ID).trim(), privateKey = String(env.CODE_APP_PRIVATE_KEY).replace(/\\n/g, "\n");
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Mosaic-Workspace/1.0" };
  const response = await fetcher(`https://api.github.com/repos/${owner}/${repository}/installation`, { headers: { ...headers, Authorization: "Bearer " + createGitHubAppJwt(appId, privateKey) } });
  if (!response.ok) refuse(502, "GITHUB_ERROR", `The GitHub App cannot reach ${owner}/${repository} (HTTP ${response.status}). Check the app id, the key and that the app is installed there.`);
  const installation = await response.json();
  return { appId, installationId: String(installation.id), privateKey, owner, repository, scopeToken: true };
}
const baseBranch = (env) => String(env.CODE_REPOSITORY_BRANCH || "main");
// api.github.com refuses requests without a User-Agent, which Workers do not add by themselves.
const agentFetch = (fetcher) => (url, init = {}) => fetcher(url, { ...init, headers: { "User-Agent": "Mosaic-Workspace/1.0", ...(init.headers || {}) } });

const view = (row, state = {}) => ({
  id: row.id, taskId: row.task_id, status: state.status || row.status, delivery: state.delivery || null, branch: state.branch || null,
  expectedBranch: taskBranchName(row.task_id), headSha: state.headSha || null, prNumber: state.prNumber || null, prUrl: state.prUrl || null,
  statusReason: state.statusReason || row.status_reason || null, packageApprovedAt: row.package_approved_at || null, packageHash: row.package_hash,
  decision: state.decision || null, decisionReason: state.decisionReason || null, reviewFindings: state.reviewFindings || null,
  repairStopReasons: state.repairStopReasons || null, attempt: state.attempt || 1, repairOf: state.repairOf || null, taskTitle: row.title, updatedAt: row.updated_at,
});

async function loadState(env, codeTaskId) {
  const row = await env.DB.prepare("SELECT package_json,state_json,version FROM project_code_delivery WHERE code_task_id=?").bind(codeTaskId).first();
  return row ? { pkg: parse(row.package_json, null), state: parse(row.state_json, {}), version: Number(row.version) } : { pkg: null, state: {}, version: null };
}
/** Saves the delivery state; a second request that read the same version is refused instead of overwriting. */
async function saveState(env, record, state) {
  const result = await env.DB.prepare("UPDATE project_code_delivery SET state_json=?,version=version+1,updated_at=? WHERE code_task_id=? AND version=?")
    .bind(JSON.stringify(state), now(), record.id, record.version).run();
  if (!result?.meta?.changes) refuse(409, "CODE_TASK_ACTIVE", "Another action changed this task. Reload and try again.");
  record.version += 1;
  record.state = state;
}

function insertTask(env, user, projectId, { taskId, key, title, pkg, state }) {
  const stamp = now();
  const row = { id: crypto.randomUUID(), task_id: taskId, title, status: "WAITING_HUMAN", package_hash: packageHash(pkg), package_md: buildPackageMd(taskId, pkg), updated_at: stamp };
  return {
    row,
    run: async () => {
      await env.DB.prepare("INSERT INTO project_code_tasks(id,project_id,owner_id,task_id,idempotency_key,title,status,package_hash,package_md,created_at,updated_at) VALUES(?,?,?,?,?,?,'WAITING_HUMAN',?,?,?,?)")
        .bind(row.id, projectId, user.id, taskId, key, title, row.package_hash, row.package_md, stamp, stamp).run();
      await env.DB.prepare("INSERT INTO project_code_delivery(code_task_id,package_json,state_json,version,updated_at) VALUES(?,?,?,0,?)")
        .bind(row.id, JSON.stringify(pkg), JSON.stringify(state), stamp).run();
    },
  };
}

/** Checks the changed files against the package and records the result as delivered or blocked. */
async function deliver(env, record, cfg, fetcher, input) {
  const base = record.state.packageSha || baseBranch(env);
  const compared = await compareToBase(cfg, base, input.head, fetcher);
  const files = [], violations = [...(input.violations || [])];
  if (compared.truncated) violations.push({ code: "diff_truncated" });
  for (const file of compared.files) {
    if (file.status === "renamed" && file.previous_filename) {
      files.push({ path: file.filename, action: "create", added: file.additions, removed: file.deletions }, { path: file.previous_filename, action: "delete", added: 0, removed: 0 });
    } else files.push({ path: file.filename, action: file.status === "removed" ? "delete" : file.status === "added" ? "create" : "modify", added: file.additions, removed: file.deletions });
    if (["added", "modified", "changed"].includes(file.status) && !file.hasPatch) violations.push({ code: "binary_or_unreadable", path: file.filename.slice(0, 200) });
  }
  violations.push(...validateChangeSet(files, { allowedPaths: record.pkg.allowedPaths, limits: record.pkg.limits }));
  const headChanged = record.state.headSha !== input.head;
  const state = {
    ...record.state, delivery: input.delivery, branch: taskBranchName(record.task_id), prNumber: input.prNumber || record.state.prNumber || null,
    prUrl: input.prUrl || record.state.prUrl || null,
    // A review belongs to one commit; new code needs a new one.
    ...(headChanged ? { reviewFindings: null, decision: null, decisionReason: null } : {}),
  };
  if (violations.length) {
    await saveState(env, record, { ...state, status: "BLOCKED", statusReason: "validation_failed", violations: violations.slice(0, 100), headSha: null });
    return;
  }
  const integrity = evaluateTestIntegrity(compared.files, { truncated: compared.truncated, packageAcceptancePaths: record.pkg.acceptanceTests.map((f) => f.path) });
  const counted = countChanges(files);
  state.evidence = keepEvidence(state.evidence, [{
    gate: "test_integrity", checkName: "tests/acceptance diff", status: integrity.status, commitSha: input.head, source: "diff",
    rulesVersion: GATE_RULES_VERSION, tool: "mosaic-diff", createdAt: now(),
  }]);
  await saveState(env, record, { ...state, status: "DELIVERED", statusReason: null, violations: [], headSha: input.head, filesChanged: counted.filesChanged, linesChanged: counted.linesChanged });
}
const keepEvidence = (existing, added) => [...(existing || []), ...added.filter((e) => !(existing || []).some((x) => x.gate === e.gate && x.checkName === e.checkName && x.commitSha === e.commitSha && x.status === e.status))].slice(-200);

/** Reads the CI check runs of the delivered commit into gate evidence. */
async function readChecks(env, record, cfg, fetcher) {
  const sha = record.state.headSha;
  if (!sha) return;
  const found = [];
  for (const run of await listCheckRuns(cfg, sha, fetcher)) {
    const gate = gateForCheckName(run.name);
    if (!gate) continue;
    found.push({ gate, checkName: run.name, status: statusFromCheckRun(run.status, run.conclusion), commitSha: sha, source: "ci", rulesVersion: GATE_RULES_VERSION, tool: "github-check", createdAt: now() });
  }
  const evidence = keepEvidence(record.state.evidence, found);
  if (evidence.length !== (record.state.evidence || []).length) await saveState(env, record, { ...record.state, evidence });
}

const gatesOf = (state) => state.headSha ? evaluateAll(state.evidence || [], state.headSha, state.waivers || []) : null;
const gateList = (state) => Object.entries(gatesOf(state) || {}).map(([gate, result]) => ({ gate, status: result.status, reasons: result.reasons }));
const approval = (gate, sha, status) => ({ gate, checkName: `approval:${gate}`, status, commitSha: sha, source: "approval", rulesVersion: GATE_RULES_VERSION, tool: "mosaic-approval", createdAt: now() });

async function submitResult(env, record, cfg, fetcher, body) {
  const branch = taskBranchName(record.task_id);
  if (body.kind === "pr") {
    const number = Number(body.pr_number);
    if (!Number.isInteger(number) || number < 1) refuse(400, "VALIDATION", "Enter the pull request number.");
    const pr = await readPullRequest(cfg, number, fetcher);
    if (pr.headRef !== branch) refuse(409, "PR_MISMATCH", "The pull request must come from the task branch.");
    if (pr.state !== "open" || pr.merged) refuse(409, "PR_NOT_OPEN", "The pull request is not open.");
    return deliver(env, record, cfg, fetcher, { delivery: "pr", head: pr.headSha.toLowerCase(), prNumber: pr.number, prUrl: pr.htmlUrl, violations: pr.baseRef !== baseBranch(env) ? [{ code: "base_branch_mismatch" }] : [] });
  }
  if (body.kind === "branch") {
    if (body.branch !== branch) refuse(409, "BRANCH_MISMATCH", "The branch must be the task branch.");
    const head = await readBranchHead(cfg, branch, fetcher);
    if (!head) refuse(409, "BRANCH_NOT_FOUND", "The task branch does not exist in the repository.");
    return deliver(env, record, cfg, fetcher, { delivery: "branch", head: head.toLowerCase() });
  }
  if (body.kind !== "diff") refuse(400, "VALIDATION", "Return a pull request, a branch or a diff.");
  if (!repositoryCapabilities(env).githubWrite) refuse(409, "DIFF_UPLOAD_DISABLED", "Writing to GitHub is switched off; return a pull request or a branch instead.");
  const diff = parseUnifiedDiff(String(body.diff || ""));
  const violations = diff.problems.length ? diff.problems : validateChangeSet(diff.files, { allowedPaths: record.pkg.allowedPaths, limits: record.pkg.limits });
  if (violations.length) return saveState(env, record, { ...record.state, status: "BLOCKED", statusReason: "validation_failed", violations: violations.slice(0, 100) });
  const ref = (await readBranchHead(cfg, branch, fetcher)) || baseBranch(env);
  const changes = [];
  for (const file of diff.files) changes.push({ path: file.path, content: applyFileDiff(await readTextFile(cfg, file.path, ref, fetcher), file) });
  // Claim the run first: of two parallel uploads only one reaches GitHub.
  await saveState(env, record, { ...record.state });
  const title = text(body.title, 200) || `Task ${record.task_id}`;
  const committed = await commitChangesToBranch(cfg, { taskId: record.task_id, baseBranch: baseBranch(env), changes, message: title, writeEnabled: true }, fetcher);
  let pr = null;
  try {
    pr = await openPullRequest(cfg, { taskId: record.task_id, baseBranch: baseBranch(env), title, body: `Mosaic task ${record.task_id}. Changes uploaded as a diff. Review and merge are human actions.`, writeEnabled: true }, fetcher);
  } catch { /* the commit exists; "Refresh from GitHub" finds the pull request later */ }
  return deliver(env, record, cfg, fetcher, { delivery: "diff", head: committed.headSha, prNumber: pr?.number, prUrl: pr?.htmlUrl });
}

async function refresh(env, record, cfg, fetcher) {
  const branch = taskBranchName(record.task_id);
  const pr = await findPullRequestByBranch(cfg, branch, fetcher);
  const head = pr && pr.state === "open" && !pr.merged ? pr.headSha : await readBranchHead(cfg, branch, fetcher);
  const before = JSON.stringify([record.state.status, record.state.headSha, record.state.prNumber, record.state.evidence?.length || 0]);
  // Without a returned result only a pull request counts: a branch alone may still be in progress.
  const open = pr && pr.state === "open" && !pr.merged;
  if (head && (open || record.state.status === "DELIVERED") && (head.toLowerCase() !== record.state.headSha || (open && !record.state.prNumber))) {
    await deliver(env, record, cfg, fetcher, { delivery: open ? "pr" : record.state.delivery, head: head.toLowerCase(), prNumber: open ? pr.number : null, prUrl: open ? pr.htmlUrl : null,
      violations: open && pr.baseRef && pr.baseRef !== baseBranch(env) ? [{ code: "base_branch_mismatch" }] : [] });
  }
  await readChecks(env, record, cfg, fetcher);
  return before !== JSON.stringify([record.state.status, record.state.headSha, record.state.prNumber, record.state.evidence?.length || 0]);
}

async function commitPackage(env, record, cfg, fetcher) {
  if (!record.package_approved_at) refuse(409, "APPROVAL_REQUIRED", "Approve the package before committing it to the task branch.");
  if (!repositoryCapabilities(env).githubWrite) refuse(409, "DIFF_UPLOAD_DISABLED", "Writing to GitHub is switched off.");
  const pkg = record.pkg, dir = `.biforge/tasks/${record.task_id}`;
  const files = [
    { path: `${dir}/SPEC.md`, content: pkg.specMd }, { path: `${dir}/ACCEPTANCE.md`, content: pkg.acceptanceMd },
    { path: `${dir}/EXECUTOR_PROMPT.md`, content: pkg.executorPromptMd }, { path: "AGENTS.md", content: pkg.agentsMd },
    ...pkg.acceptanceTests.map((f) => ({ path: f.path, content: f.content })),
  ];
  const out = await commitTaskPackage(cfg, { taskId: record.task_id, baseBranch: baseBranch(env), files, message: `Task package ${record.task_id} (approved)`, writeEnabled: true }, fetcher);
  // The result is compared against this commit, so the package itself is not counted as a change of the result.
  const sha = out.commitShas.filter(Boolean).pop() || (await readBranchHead(cfg, out.branch, fetcher));
  await saveState(env, record, { ...record.state, branch: out.branch, packageSha: isCommitSha(sha) ? sha.toLowerCase() : null });
}

async function review(env, record, body) {
  if (record.state.status !== "DELIVERED") refuse(409, "NOT_DELIVERED", "The result has not been delivered yet.");
  const findings = buildReviewFindings({
    commitSha: record.state.headSha, delivery: record.state.delivery, filesChanged: record.state.filesChanged, linesChanged: record.state.linesChanged,
    violations: record.state.violations || [], gates: gateList(record.state), notes: text(body.notes, 2000) || null,
  });
  await saveState(env, record, { ...record.state, reviewFindings: findings });
}

async function decide(env, record, body) {
  const state = record.state, decision = String(body.decision || ""), reason = text(body.reason, 1000);
  if (!["accept", "repair", "reject"].includes(decision)) refuse(400, "VALIDATION", "The decision must be accept, repair or reject.");
  if (state.status !== "DELIVERED") refuse(409, "NOT_DELIVERED", "The result has not been delivered yet.");
  if (state.decision) refuse(409, "DECISION_EXISTS", "A decision is already recorded for this task.");
  if (decision === "accept" && state.reviewFindings?.hasUnresolvedHigh && !reason) refuse(409, "HIGH_FINDINGS", "Accepting with serious findings needs your reason.");
  if (decision !== "accept" && !reason) refuse(400, "VALIDATION", "Write down the reason.");
  const evidence = decision === "repair" ? state.evidence : keepEvidence(state.evidence, [approval("review", state.headSha, decision === "accept" ? "PASS" : "FAIL")]);
  await saveState(env, record, { ...state, evidence, decision, decisionReason: reason || null });
}

async function repair(env, user, projectId, record, body) {
  const state = record.state;
  if (state.status !== "DELIVERED") refuse(409, "NOT_DELIVERED", "The result has not been delivered yet.");
  if (state.childId) refuse(409, "NOT_LATEST", "A newer attempt exists. Open the latest one.");
  if (state.repairStopReasons?.length) return { action: "stopped", reasons: state.repairStopReasons };
  const triggered = ["repair", "reject"].includes(state.decision) || state.reviewFindings?.hasUnresolvedHigh || ["ci", "reviewer", "human"].includes(body.trigger);
  if (!triggered) refuse(409, "REPAIR_NOT_TRIGGERED", "Repair needs a failed check, a serious finding or your decision.");
  if (body.flaky && !state.ciRestarts) { await saveState(env, record, { ...state, ciRestarts: 1 }); return { action: "ci_restart" }; }
  const classified = classifyFailure({ gates: gateList(state), highFindings: state.reviewFindings?.highCount || 0, decision: state.decision, decisionReason: state.decisionReason });
  const attempt = state.attempt || 1;
  const history = [...(state.history || []), { attempt, errorSignature: classified.signature, diffHash: null, failingTests: null }];
  const stop = evaluateRepairStop({ priorRepairs: attempt - 1, history });
  if (stop.stop) {
    await saveState(env, record, { ...state, repairStopReasons: stop.reasons });
    return { action: "stopped", reasons: stop.reasons, diagnostic: buildDiagnosticReport({ taskId: record.task_id, codeTaskId: record.id, reasons: stop.reasons, kind: classified.kind, summary: classified.summary, attempts: history }) };
  }
  const pkg = {
    ...record.pkg,
    executorPromptMd: buildRepairPrompt(record.pkg.executorPromptMd, {
      kind: classified.kind, summary: classified.summary, attempts: history.map((h) => `attempt ${h.attempt}`), logExcerpt: text(body.log_excerpt, 4000) || null, links: [],
    }),
  };
  const child = insertTask(env, user, projectId, { taskId: record.task_id, key: "repair:" + record.id, title: record.title, pkg, state: { attempt: attempt + 1, repairOf: record.id, history } });
  await child.run();
  await saveState(env, record, { ...state, childId: child.row.id });
  return { action: "repair_started", child: view(child.row, { attempt: attempt + 1, repairOf: record.id }) };
}

/** Returns a response for coding-task routes, or null when the path belongs to another handler. */
export async function handleDelivery(request, env, user, project, parts, fetchImpl = (url, init) => fetch(url, init)) {
  try {
    return await route(request, env, user, project, parts, agentFetch(fetchImpl));
  } catch (error) {
    if (error instanceof Refusal) return fail(error.status, error.message, error.code);
    if (error instanceof CodeExecutorError) return fail(400, error.message, error.code);
    const reason = String(error?.message || "");
    if (/^(github_|permissions_|invalid_|path_|file_)[a-z0-9_:-]*$/i.test(reason)) return fail(502, `GitHub refused or could not answer (${reason}).`, "GITHUB_ERROR");
    throw error;
  }
}

async function route(request, env, user, project, parts, fetcher) {
  const method = request.method;
  const projectId = project.id;
  if (parts[1] === "code" && parts.length === 2 && method === "GET") {
    const result = await env.DB.prepare("SELECT * FROM project_code_tasks WHERE project_id=? AND owner_id=? ORDER BY created_at DESC LIMIT 200").bind(projectId, user.id).all();
    const views = [];
    for (const row of result.results || []) views.push(view(row, (await loadState(env, row.id)).state));
    return ok(views);
  }
  if (parts[1] === "code" && parts[2] === "manual" && method === "POST") return createManual(request, env, user, project);
  if (parts[1] !== "tasks" || !parts[2]) return null;
  if (parts[3] === "gates") return gates(request, env, user, projectId, parts);
  if (parts[3] !== "code" || !parts[4]) return null;
  const row = await env.DB.prepare("SELECT * FROM project_code_tasks WHERE id=? AND task_id=? AND project_id=? AND owner_id=?").bind(parts[4], parts[2], projectId, user.id).first();
  if (!row) return fail(404, "Coding task not found.", "NOT_FOUND");
  const record = { ...row, ...(await loadState(env, row.id)) };
  const current = () => view(row, record.state);
  const action = parts[5] || "";
  if (!action && method === "GET") return ok(current());
  if (action === "package" && method === "GET") return ok({ filename: "PACKAGE.md", text: row.package_md });
  if (action === "download" && method === "GET") {
    return new Response(row.package_md, { headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": 'attachment; filename="PACKAGE.md"', "cache-control": "no-store" } });
  }
  if (method !== "POST") return null;
  const body = await request.json().catch(() => ({}));
  const status = record.state.status || row.status;
  if (action === "approve" || action === "cancel") {
    if (status !== "WAITING_HUMAN" && !(action === "cancel" && status === "BLOCKED")) return fail(409, "This task is closed for that action.", "CODE_TASK_CLOSED");
    const stamp = now();
    if (action === "approve") {
      await env.DB.prepare("UPDATE project_code_tasks SET package_approved_at=?,updated_at=? WHERE id=? AND owner_id=?").bind(stamp, stamp, row.id, user.id).run();
      return ok(view({ ...row, package_approved_at: stamp, updated_at: stamp }, record.state));
    }
    const reason = text(body.reason, 500) || "Closed by you";
    await env.DB.prepare("UPDATE project_code_tasks SET status='FAILED',status_reason=?,updated_at=? WHERE id=? AND owner_id=?").bind(reason, stamp, row.id, user.id).run();
    if (record.version !== null) await saveState(env, record, { ...record.state, status: "FAILED", statusReason: reason });
    return ok(view({ ...row, status: "FAILED", status_reason: reason, updated_at: stamp }, record.state));
  }
  if (!["result", "refresh", "commit-package", "review", "decide", "repair"].includes(action)) return null;
  if (status === "FAILED") return fail(409, "This task is closed for that action.", "CODE_TASK_CLOSED");
  const needsGithub = ["result", "refresh", "commit-package"].includes(action);
  if (needsGithub && !repositoryCapabilities(env).manualDelivery.githubRead) return fail(409, "GitHub is not connected, so results cannot be read or written.", "GITHUB_NOT_CONFIGURED");
  if (!record.pkg) {
    if (!needsGithub) return fail(409, "The result has not been delivered yet.", "NOT_DELIVERED");
    return fail(409, "This task was created before results could be returned. Create a new coding task.", "PACKAGE_INVALID");
  }
  if (action === "review") { await review(env, record, body); return ok(current()); }
  if (action === "decide") { await decide(env, record, body); return ok(current()); }
  if (action === "repair") {
    const out = await repair(env, user, projectId, record, body);
    return ok({ ...out, codeTask: current() });
  }
  if (action === "result") {
    if (!row.package_approved_at) return fail(409, "Approve the package first.", "APPROVAL_REQUIRED");
    if (status !== "WAITING_HUMAN" && status !== "BLOCKED") return fail(409, "The task is not waiting for a result.", "CODE_TASK_CLOSED");
  }
  const cfg = await connection(env, fetcher);
  if (action === "result") { await submitResult(env, record, cfg, fetcher, body); await readChecks(env, record, cfg, fetcher); return ok(current()); }
  if (action === "commit-package") { await commitPackage(env, record, cfg, fetcher); return ok(current()); }
  const changed = await refresh(env, record, cfg, fetcher);
  return ok(current(), 200, { changed });
}

/** Checks of the latest attempt of a task, at its delivered commit. */
async function gates(request, env, user, projectId, parts) {
  const rows = await env.DB.prepare("SELECT * FROM project_code_tasks WHERE project_id=? AND owner_id=? AND task_id=? ORDER BY created_at DESC LIMIT 20").bind(projectId, user.id, parts[2]).all();
  let latest = null;
  for (const row of rows.results || []) {
    const record = { ...row, ...(await loadState(env, row.id)) };
    if (!latest || (record.state.attempt || 1) > (latest.state.attempt || 1)) latest = record;
  }
  const state = latest?.state || {};
  if (request.method === "GET" && parts.length === 4) {
    const results = gatesOf(state);
    return ok(results ? { commit: state.headSha, gates: results, manifest: releaseManifest(results, state.evidence || [], state.headSha, state.waivers || []) } : { commit: null, gates: null });
  }
  if (request.method !== "POST" || !["approve", "waive"].includes(parts[5])) return null;
  const gate = parts[4];
  if (!state.headSha) return fail(409, "Checks appear after a result from the task branch is linked.", "NO_HEAD");
  if (!isGateName(gate)) return fail(400, "That check cannot be set by hand.", "INVALID_GATE");
  const body = await request.json().catch(() => ({}));
  if (parts[5] === "approve") {
    if (!["requirements", "spec", "review"].includes(gate)) return fail(400, "Only CI can set this check.", "INVALID_GATE");
    const status = body.status === "FAIL" ? "FAIL" : "PASS";
    await saveState(env, latest, { ...state, evidence: keepEvidence(state.evidence, [approval(gate, state.headSha, status)]) });
  } else {
    const reason = text(body.reason, 1000);
    if (!reason || body.commit_sha !== state.headSha) return fail(400, "Write down the reason for the commit shown.", "VALIDATION");
    await saveState(env, latest, { ...state, waivers: [...(state.waivers || []).filter((w) => w.gate !== gate || w.commitSha !== state.headSha), { gate, commitSha: state.headSha, reason, actor: user.login || "owner" }] });
  }
  return ok({ commit: state.headSha, gates: gatesOf(latest.state) });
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
  const pkg = buildTaskPackageFromBrief({ taskId, projectId: project.id, goal, constraints: text(body.constraints, 4000) || undefined,
    acceptanceCriteria: text(body.acceptance_criteria, 4000) || undefined, allowedPaths: Array.isArray(body.allowed_paths) ? body.allowed_paths.map((p) => text(p, 300)) : undefined, sensitivity: "normal" });
  const task = insertTask(env, user, project.id, { taskId, key, title: goal.slice(0, 200), pkg, state: {} });
  await task.run();
  return ok({ taskId, codeTask: view(task.row), created: true }, 201);
}
