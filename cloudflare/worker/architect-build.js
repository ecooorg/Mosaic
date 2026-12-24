// Runs the staged builder core (`appBuilder/`) inside the queue consumer.
// Loaded with a dynamic import: the core brings the TypeScript compiler, which no other request needs.
//
// One build is split into slices. The queue runs one message at a time, so a build that writes files for longer than
// SLICE_MS saves its state and goes to the back of the queue; finished files are never generated twice.
import { runBuild, buildStandaloneIndex, SCHEMA_VERSION } from "../../appBuilder/index.ts";

const SLICE_MS = 5 * 60 * 1000;
// A queue consumer is stopped by the platform after 15 minutes.
const HARD_LIMIT_MS = 12 * 60 * 1000;
export const MAX_SLICES = 6;
const MODEL_ID = "gemini-cascade";
const OUTPUT_TOKENS = 32768;

/** Goals the static-site core cannot serve: another language, a server or a command-line tool. They use the single-pass build. */
export function needsOtherStack(text) {
  return /\b(?:python|django|flask|fastapi|java(?!\s*script)|kotlin|swift|golang|rust|php|laravel|ruby|rails|c\+\+|c#|\.net|node\.?js|express(?:\.js)?|nest\.?js|next\.?js|postgres(?:ql)?|mysql|mongodb|docker|telegram|discord|backend|back-end|server-side|rest api|graphql|command[- ]line|cli|arduino|android app|ios app|chrome extension)\b|\u0442\u0435\u043b\u0435\u0433\u0440\u0430\u043c|\u0431\u044d\u043a\u0435\u043d\u0434|\u0431\u0435\u043a\u0435\u043d\u0434|\u0441\u0435\u0440\u0432\u0435\u0440\u043d|\u043f\u0438\u0442\u043e\u043d|\u043a\u043e\u043c\u0430\u043d\u0434\u043d[\u0430-\u044f]+ \u0441\u0442\u0440\u043e\u043a/i.test(String(text || "").replace(/\b(?:no|not|without|never)\s+(?:(?:a|an|any|need|require|use|using)\s+)*[\w.+#-]+/gi, " "));
}

const buildPrefix = (payload) => "project-builds/" + payload.ownerId + "/" + payload.projectId + "/" + payload.jobId + "/";

async function readState(env, stateKey) {
  if (typeof env.RESULTS?.get !== "function") return null;
  const object = await env.RESULTS.get(stateKey);
  if (!object) return null;
  try { return JSON.parse(await object.text()); } catch { return null; }
}
const STAGE_NOTE = { preflight: "Preparing the build.", intent: "Understanding the request.", spec: "Writing the specification.", plan: "Planning the files.", code: "Writing the files.", waiting_model: "Waiting for the model.", check: "Checking and repairing the files." };

/**
 * @returns {Promise<{kind:"delivered",sources:object,packFiles:object,report:object,model:string}|{kind:"continue"}|{kind:"cancelled"}|{kind:"unsuitable",reason:string}>}
 * Throws when no model answered, so the caller's normal retry applies and the finished files are reused.
 */
export async function runStagedBuild(env, payload, { job, project, runCascade, logEvent, safePath, now, stateKey, options = {} }) {
  const sliceMs = options.sliceMs ?? SLICE_MS, hardMs = options.hardMs ?? HARD_LIMIT_MS;
  const slice = Number(payload.slice || 0), started = Date.now();
  const saved = await readState(env, stateKey);
  // `active` survives only when the previous run was killed by the platform (CPU, memory or time): do not repeat that.
  if (saved?.active) return { kind: "unsuitable", reason: "previous_run_interrupted" };
  const units = saved?.units || {};
  let state = saved?.state || null, frozen = false, yielded = false, modelDown = false, lastModel = saved?.model || "", unitsWritten = 0, lastProgress = "", lastProgressAt = 0;
  const abort = new AbortController(), timer = setTimeout(() => abort.abort("build time limit"), hardMs);

  const persist = async (active) => env.RESULTS.put(stateKey, JSON.stringify({ active, model: lastModel, units, state }), { httpMetadata: { contentType: "application/json" } });
  const jobStatus = async () => (await env.DB.prepare("SELECT status FROM project_build_jobs WHERE id=? AND project_id=? AND owner_id=?").bind(job.id, payload.projectId, payload.ownerId).first())?.status;
  const progress = async (next) => {
    const files = [];
    for (const unit of next.plan?.units || []) {
      const path = safePath(unit.path);
      if (!path) continue;
      const done = Object.values(units).find((item) => item.path === path);
      if (unit.status === "done" && done) files.push({ path, objectKey: done.objectKey, size: done.size, sha256: done.sha256, state: "ready" });
      else files.push({ path, state: unit.status === "running" ? "working" : unit.status === "failed" ? "failed" : "pending" });
    }
    const filesJson = JSON.stringify(files), report = JSON.stringify({ progress: { stage: next.stage, callsUsed: next.callsUsed, callsBudget: next.callsBudget } });
    // The model-call counter alone is not worth a write each time; the timestamp still has to move for the stall detector.
    if (filesJson + next.stage === lastProgress && Date.now() - lastProgressAt < 20000) return;
    lastProgress = filesJson + next.stage; lastProgressAt = Date.now();
    await env.DB.prepare("UPDATE project_build_jobs SET files_json=?,report_json=?,note=?,updated_at=? WHERE id=? AND owner_id=? AND status='running'")
      .bind(filesJson, report, STAGE_NOTE[next.stage] || "Building.", now(), job.id, payload.ownerId).run();
  };

  const ports = {
    model: {
      async complete({ role, system, prompt, maxOutputTokens, signal }) {
        try {
          const out = await runCascade(env, role === "coder" ? "strong" : "light", {
            messages: [{ role: "system", content: system }, { role: "user", content: prompt }], maxTokens: maxOutputTokens, temperature: 0.25, json: role === "planner", signal
          }, { workspace: "architect", requestId: "build-" + job.id });
          modelDown = false; lastModel = out.model;
          return { text: out.reply, finishReason: /max_tokens|length/i.test(out.finishReason || "") ? "length" : "stop", modelId: out.model };
        } catch (error) {
          modelDown = true;
          return { code: "unavailable", message: String(error?.message || "AI_FAILED").slice(0, 200) };
        }
      }
    },
    store: {
      async saveJob(next) {
        // After a stop the engine still writes a closing state; keeping it would lose the unfinished plan.
        if (frozen || next.stage === "done") return;
        state = structuredClone(next);
        await persist(true);
        await progress(next);
      },
      loadJob: async () => state,
      listResumable: async () => [],
      async putUnitResult(record) {
        const unit = state?.plan?.units.find((item) => item.id === record.unitId), path = safePath(unit?.path);
        if (!path) return;
        const bytes = new TextEncoder().encode(record.content), objectKey = buildPrefix(payload) + "files/" + path;
        await env.RESULTS.put(objectKey, bytes, { httpMetadata: { contentType: "text/plain; charset=utf-8" }, customMetadata: { jobId: job.id, path, sha256: record.contentHash } });
        units[record.cacheKey] = { path, unitId: record.unitId, objectKey, size: bytes.byteLength, sha256: record.contentHash };
        unitsWritten += 1;
      },
      async getUnitResult(cacheKey) {
        const unit = units[cacheKey];
        const object = unit && typeof env.RESULTS?.get === "function" ? await env.RESULTS.get(unit.objectKey) : null;
        return object ? { jobId: job.id, unitId: unit.unitId, cacheKey, content: await object.text(), contentHash: unit.sha256, createdAt: now() } : null;
      },
      // The caller stores the archive together with the file list and the job result.
      putArtifact: async () => job.id
    },
    events: {
      emit(event) {
        if (event.level === "info" && !/^(?:stage_changed|unit_done|job_done|.*_repair_accepted)$/.test(event.type)) return;
        const data = event.data || {};
        logEvent("architect_build_" + event.type, { jobId: job.id, unitId: event.unitId || data.unitId, path: data.path, stage: data.stage, reason: String(data.reason || "").slice(0, 160) || undefined, issues: Array.isArray(data.issues) ? data.issues.slice(0, 4).map((issue) => String(issue?.message || issue).slice(0, 160)) : undefined, callsUsed: data.callsUsed });
      }
    },
    clock: {
      now: () => Date.now(),
      sleep: (ms, signal) => new Promise((resolve) => {
        if (signal?.aborted || Number(env.AI_RETRY_DELAY_MS) === 0) return resolve();
        const wait = setTimeout(resolve, ms);
        signal?.addEventListener("abort", () => { clearTimeout(wait); resolve(); }, { once: true });
      })
    }
  };

  const taskText = [job.goal, job.constraints_text && "Constraints: " + job.constraints_text, job.approved_brief && "User-approved brief: " + job.approved_brief, job.user_notes && "User notes: " + job.user_notes, "Project name: " + project.name].filter(Boolean).join("\n\n");
  let result;
  try {
    result = await runBuild({ schemaVersion: SCHEMA_VERSION, jobId: job.id, projectId: payload.projectId, userId: payload.ownerId, taskText }, ports, {
      modelId: MODEL_ID, resumeFrom: state, signal: abort.signal, maxOutputTokens: OUTPUT_TOKENS, requireRuntimeCheck: true,
      isCancelled: async () => {
        if (frozen) return true;
        if (await jobStatus() === "cancelled") { frozen = true; return true; }
        if (state?.stage === "code" && unitsWritten > 0 && slice < MAX_SLICES && Date.now() - started >= sliceMs) { frozen = true; yielded = true; return true; }
        return false;
      }
    });
  } finally { clearTimeout(timer); }
  if (await jobStatus() === "cancelled") return { kind: "cancelled" };

  const planned = result.state.plan?.units || [], complete = planned.length > 0 && planned.every((unit) => unit.status === "done" || unit.status === "skipped");
  // Time ran out during the final repairs: everything is written, so deliver what the last accepted check saw.
  if (complete) {
    const files = {};
    for (const file of result.sources) { const path = safePath(file.path); if (path) files[path] = file.content; }
    const pack = Object.fromEntries(result.packFiles.map((file) => [file.path, file.content]));
    return { kind: "delivered", sources: files, packFiles: pack, report: result.report, model: lastModel };
  }
  if ((yielded || abort.signal.aborted) && slice < MAX_SLICES) { await persist(false); return { kind: "continue" }; }
  if (modelDown) { await persist(false); throw new Error("AI_ALL_MODELS_FAILED"); }
  return { kind: "unsuitable", reason: String(result.report.failureReason || "staged_build_incomplete").slice(0, 200) };
}

/** Self-contained page for projects whose scripts import each other; null when there is nothing to inline. */
export function selfContainedPage(files) {
  const built = buildStandaloneIndex(new Map(Object.entries(files)));
  return built?.changed ? built.html : null;
}
