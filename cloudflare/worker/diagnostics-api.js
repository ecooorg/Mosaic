// Owner-scoped diagnostics built from what is really stored. No prompts, answers or credentials are recorded.
import JSZip from "jszip";
import { redactSecrets } from "../../server/redact.ts";

const KEEP_MS = 72 * 60 * 60 * 1000;
const reply = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const file = (body, type, name) => new Response(body, { headers: { "content-type": type, "cache-control": "no-store", ...(name ? { "content-disposition": 'attachment; filename="' + name + '"' } : {}) } });
const clean = (value, max) => redactSecrets(String(value || "")).replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
const name = (value) => String(value || "event").replace(/[^a-zA-Z0-9_.:-]/g, "_").slice(0, 80);

/** Best effort: a missing table or a database fault must never break the request being diagnosed. */
export async function recordEvent(env, ownerId, { level = "info", component = "api", event, message = "", requestId = "" }) {
  try {
    await env.DB.prepare("INSERT INTO diagnostic_events(id,owner_id,at,level,component,event,message,request_id) VALUES(?,?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), ownerId, new Date().toISOString(), level, name(component), name(event), clean(message, 300), clean(requestId, 100)).run();
  } catch {
    console.warn(JSON.stringify({ event: "diagnostic_event_not_stored", component: name(component) }));
  }
}

export async function purgeOldEvents(env) {
  await env.DB.prepare("DELETE FROM diagnostic_events WHERE at<?").bind(new Date(Date.now() - KEEP_MS).toISOString()).run();
}

async function rows(env, sql, ...values) {
  const result = await env.DB.prepare(sql).bind(...values).all();
  return result.results || [];
}

export async function systemReport(env, user, keys) {
  const checks = [];
  const check = async (id, run) => {
    try { checks.push({ name: id, ...(await run()) }); }
    catch (error) { checks.push({ name: id, status: "FAIL", detail: clean(error?.message || "check failed", 160) }); }
  };
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  await check("database", async () => { await rows(env, "SELECT 1 AS ok"); return { status: "PASS", detail: "Query answered." }; });
  await check("diagnostic_log", async () => { await rows(env, "SELECT id FROM diagnostic_events WHERE owner_id=? LIMIT 1", user.id); return { status: "PASS", detail: "Event table is readable." }; });
  await check("file_storage", async () => { await env.RESULTS.list({ limit: 1 }); return { status: "PASS", detail: "Storage answered." }; });
  await check("task_queue", async () => (env.TASKS ? { status: "PASS", detail: "Queue is connected; delivery is proven only by a finished task." } : { status: "FAIL", detail: "Queue is not connected." }));
  await check("ai_keys", async () => (keys.ai ? { status: "PASS", detail: keys.ai + " model key(s) configured; the provider was not called." } : { status: "FAIL", detail: "No model key configured." }));
  await check("web_search", async () => (keys.search ? { status: "PASS", detail: "A search key is configured; the provider was not called." } : { status: "WARN", detail: "No search key configured." }));
  for (const [id, table, failed] of [["builds_24h", "project_build_jobs", "failed"], ["tasks_24h", "project_tasks", "FAILED"]]) {
    await check(id, async () => {
      const column = table === "project_tasks" ? "state" : "status";
      const found = await rows(env, "SELECT id FROM " + table + " WHERE owner_id=? AND " + column + "=? AND updated_at>?", user.id, failed, since);
      return found.length ? { status: "WARN", detail: found.length + " failed in the last 24 hours." } : { status: "PASS", detail: "No failures in the last 24 hours." };
    });
  }
  await check("errors_24h", async () => {
    const found = await rows(env, "SELECT id FROM diagnostic_events WHERE owner_id=? AND level='error' AND at>? LIMIT 100", user.id, since);
    return found.length ? { status: "WARN", detail: found.length + " error event(s) in the last 24 hours." } : { status: "PASS", detail: "No error events in the last 24 hours." };
  });
  const overall = checks.some((c) => c.status === "FAIL") ? "FAIL" : checks.some((c) => c.status === "WARN") ? "WARN" : "PASS";
  return { overall, timestamp: new Date().toISOString(), runtime: { backend: "cloudflare-workers" }, checks };
}

async function events(env, user) {
  return rows(env, "SELECT at,level,component,event,message,request_id FROM diagnostic_events WHERE owner_id=? ORDER BY at DESC LIMIT 500", user.id);
}
const logText = (list) => "Mosaic diagnostic log (last 72 hours, newest first). No prompts, answers or credentials.\n"
  + (list.length ? list.map((e) => [e.at, String(e.level).toUpperCase(), e.component, e.event, e.message, e.request_id].filter(Boolean).join(" ")).join("\n") : "No events recorded.") + "\n";

async function archive(env, user, keys, fileName) {
  const list = await events(env, user);
  const zip = new JSZip();
  zip.file("system.json", JSON.stringify(await systemReport(env, user, keys), null, 2));
  zip.file("session.log", logText(list));
  zip.file("project-events.json", JSON.stringify(await rows(env, "SELECT project_id,event_type,details_json,created_at FROM project_events WHERE owner_id=? ORDER BY created_at DESC LIMIT 500", user.id), null, 2));
  zip.file("builds.json", JSON.stringify(await rows(env, "SELECT id,project_id,status,outcome,error_code,note,created_at,updated_at FROM project_build_jobs WHERE owner_id=? ORDER BY created_at DESC LIMIT 100", user.id), null, 2));
  return file(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }), "application/zip", fileName);
}

/** `route` is the path after /api/diagnostics/ or /api/projects/diagnostics/. Returns null for anything else. */
export async function handleDiagnostics(request, env, user, route, requestId, keys) {
  const method = request.method;
  if (method === "POST" && route === "client-events") {
    const body = await request.json().catch(() => ({}));
    const list = Array.isArray(body?.events) ? body.events.slice(-40).filter((item) => item && typeof item === "object") : [];
    for (const item of list) {
      await recordEvent(env, user.id, { level: ["error", "warn"].includes(item.level) ? item.level : "info", component: "browser", event: item.event || "client_event", message: item.message, requestId: item.requestId });
    }
    return reply({ success: true, accepted: list.length, data: { accepted: list.length } });
  }
  if (method === "POST" && route === "client-render") {
    const body = await request.json().catch(() => ({}));
    await recordEvent(env, user.id, { component: "conversation", event: "conversation_client_render", message: String(body?.productMode || ""), requestId: body?.requestId || requestId });
    return reply({ success: true, ok: true });
  }
  if (method !== "GET") return null;
  if (route === "system" || route === "operations" || route === "runtime") return reply({ success: true, data: await systemReport(env, user, keys) });
  if (route === "session-log") return file(logText(await events(env, user)), "text/plain; charset=utf-8");
  if (route === "export" || route === "all-logs") return archive(env, user, keys, route === "export" ? "mosaic-diagnostics.zip" : "mosaic-all-logs.zip");
  return null;
}
