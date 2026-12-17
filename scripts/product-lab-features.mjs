/**
 * Product Lab: checks the functions beyond plain chat against the live staging Worker, as the Product Lab
 * service account (GitHub OIDC). Synthetic data only. Writes features.json and fails when a check fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { productLabAuthorizationHeader } from './product-lab-auth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, process.env.PRODUCT_LAB_OUT_DIR || 'artifacts/product-lab');
const BASE = String(process.env.PRODUCT_LAB_BASE_URL || '').replace(/\/+$/, '');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];

async function call(route, { method = 'GET', body, raw, headers = {}, timeoutMs = 120000 } = {}) {
  const response = await fetch(BASE + route, {
    method, signal: AbortSignal.timeout(timeoutMs),
    headers: { authorization: await productLabAuthorizationHeader(), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  let json = null; try { json = JSON.parse(bytes.toString('utf8')); } catch { /* binary or text */ }
  return { status: response.status, json, data: json?.data ?? null, bytes, text: bytes.toString('utf8') };
}
function expect(condition, message, response) {
  if (!condition) throw new Error(message + (response ? ` (HTTP ${response.status}${response.json?.code ? ' ' + response.json.code : ''})` : ''));
}
async function check(id, run) {
  const started = Date.now();
  try { results.push({ id, status: 'PASS', detail: (await run()) || '', ms: Date.now() - started }); }
  catch (error) { results.push({ id, status: 'FAIL', detail: String(error?.message || error).replace(/https?:\/\/\S+/g, '[URL]').slice(0, 300), ms: Date.now() - started }); }
  console.log(`${results.at(-1).status} ${id} ${results.at(-1).detail}`);
}

const upload = (name, raw) => call('/api/attach', { method: 'POST', raw, headers: { 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(name) } });
const chat = async (question, attachments) => {
  const response = await call('/api/agent/conversational', { method: 'POST', body: { brief: { decision: question }, history: [], ...(attachments ? { attachments } : {}) } });
  expect(response.status === 200 && response.data?.reply, 'no reply', response);
  return { reply: String(response.data.reply), meta: response.json.meta || {} };
};

function redPng(size = 64) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => [220, 20, 20]).flat())]);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(size).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}

async function main() {
  if (!BASE) throw new Error('PRODUCT_LAB_BASE_URL is required');

  await check('attach_text_in_chat', async () => {
    const file = await upload('note.txt', Buffer.from('The storage room code word is PELICAN.'));
    expect(file.status === 200 && /PELICAN/.test(file.data?.text), 'file was not read', file);
    const { reply } = await chat('What is the code word in my file? Answer with the word.', [file.data]);
    expect(/pelican/i.test(reply), 'the model did not see the file: ' + reply.slice(0, 80));
  });
  await check('attach_image_in_chat', async () => {
    const file = await upload('square.png', redPng());
    expect(file.status === 200 && file.data?.nativeId, 'image was not stored', file);
    const { reply } = await chat('What single colour fills the attached image? Answer with one English word.', [file.data]);
    expect(/red/i.test(reply), 'the model did not see the image: ' + reply.slice(0, 80));
  });
  for (const [route, body] of [
    ['neutralize', { brief: { decision: 'I have already decided to move to Chur next month.' } }],
    ['understand', { brief: { decision: 'Should I move to Chur or stay where I live now?' }, history: [] }],
  ]) {
    await check('expert_' + route, async () => {
      const response = await call('/api/' + route, { method: 'POST', body });
      expect(response.status === 200 && response.data && typeof response.data === 'object', 'no structured result', response);
      expect(!('analysis' in response.data && 'reply' in response.data), 'generic placeholder result');
      return 'fields: ' + Object.keys(response.data).slice(0, 8).join(',');
    });
  }
  const document = { title: 'Product Lab', blocks: [{ type: 'heading', text: 'Отчёт' }, { type: 'paragraph', text: 'Grüße aus Chur.' }] };
  for (const [format, magic] of [['docx', 'PK'], ['pdf', '%PDF']]) {
    await check('export_' + format, async () => {
      const response = await call('/api/export-document', { method: 'POST', body: { format, document } });
      expect(response.status === 200 && response.bytes.subarray(0, magic.length).toString() === magic, 'no file', response);
      return response.bytes.length + ' bytes';
    });
  }
  await check('web_search_in_chat', async () => {
    const { reply, meta } = await chat('Search the web: what is the latest Node.js LTS release? Include a source link.');
    expect(meta.searchStatus === 'used', 'search status ' + meta.searchStatus);
    expect(/https?:\/\//.test(reply), 'reply has no source link');
    return 'provider ' + meta.searchProvider;
  });
  await check('weather_in_chat', async () => {
    const { meta } = await chat('What is the current weather in Chur?');
    expect(meta.weatherEvidence, 'no live weather data was used');
  });

  let projectId = '';
  const project = () => '/api/projects/' + encodeURIComponent(projectId);
  await check('project_state_survives_reload', async () => {
    const created = await call('/api/projects', { method: 'POST', body: { name: 'product-lab-features-' + Date.now() } });
    expect(created.status === 201, 'project not created', created);
    projectId = created.data.id;
    const state = { passport: { status: 'confirmed', executor: 'manual', goal: 'A small tip calculator' }, marker: 'saved' };
    const saved = await call(project() + '/state', { method: 'PUT', body: { expected_version: created.data.state_version, state } });
    expect(saved.status === 200, 'state not saved', saved);
    const stale = await call(project() + '/state', { method: 'PUT', body: { expected_version: created.data.state_version, state: {} } });
    expect(stale.status === 409, 'a stale write was accepted', stale);
    const loaded = await call(project());
    expect(loaded.data?.state?.marker === 'saved', 'state was lost', loaded);
  });
  await check('coding_task_package', async () => {
    const made = await call(project() + '/code/manual', { method: 'POST', body: { goal: 'Add a health page' } });
    expect(made.status === 201, 'task not created', made);
    const { id, taskId } = made.data.codeTask;
    const root = `${project()}/tasks/${taskId}/code/${id}`;
    const pack = await call(root + '/package');
    expect(/Task Package/.test(pack.data?.text), 'no package', pack);
    const closed = await call(root + '/cancel', { method: 'POST', body: { reason: 'Product Lab' } });
    expect(closed.data?.status === 'FAILED', 'task not closed', closed);
  });
  await check('architect_plan_approval_task', async () => {
    const plan = await call(project() + '/plans', { method: 'POST', body: { goal: 'A small tip calculator web page' } });
    expect(plan.status === 201 && plan.data?.nodes?.length, 'no plan', plan);
    const approved = await call(`${project()}/approvals/${plan.data.approvalId}/decision`, { method: 'POST', body: { decision: 'APPROVED' } });
    expect(approved.status === 200, 'plan not approved', approved);
    const taskId = plan.data.nodes[0].id;
    let task = (await call(`${project()}/tasks/${taskId}`)).data;
    expect(task?.state === 'READY', 'task is ' + task?.state);
    const queued = await call(`${project()}/tasks/${taskId}/queue`, { method: 'POST', body: { expected_version: task.version } });
    expect(queued.status === 200, 'task not queued', queued);
    for (const deadline = Date.now() + 240000; Date.now() < deadline;) {
      await sleep(6000);
      task = (await call(`${project()}/tasks/${taskId}`)).data;
      if (['VALIDATING', 'DONE', 'FAILED'].includes(task?.state)) break;
    }
    expect(task?.state === 'VALIDATING', 'task ended as ' + task?.state);
    const artifacts = (await call(project() + '/artifacts')).data || [];
    expect(artifacts.length > 0, 'no deliverable file');
    const done = await call(`${project()}/tasks/${taskId}/validate`, { method: 'POST', body: { expected_version: task.version, passed: true, evidence: ['Product Lab: a deliverable file exists.'] } });
    expect(done.data?.state === 'DONE', 'task not completed', done);
    return `plan source ${plan.data.source}, ${plan.data.nodes.length} tasks`;
  });
  await check('build_cancel', async () => {
    const started = await call(project() + '/code/build', { method: 'POST', body: { goal: 'A small tip calculator web page' } });
    expect(started.status === 202, 'build not started', started);
    const job = `${project()}/code/build/${started.data.jobId}`;
    const cancelled = await call(job + '/cancel', { method: 'POST', body: {} });
    expect(cancelled.data?.cancelled, 'not cancelled', cancelled);
    await sleep(45000);
    const after = await call(job);
    expect(after.data?.status === 'cancelled', 'status became ' + after.data?.status, after);
  });
  await check('diagnostics', async () => {
    const report = await call('/api/projects/diagnostics/system');
    expect(report.data?.checks?.length, 'no checks', report);
    const failed = report.data.checks.filter((item) => item.status === 'FAIL');
    expect(!failed.length, 'failing: ' + failed.map((item) => item.name + ' ' + item.detail).join('; '));
    return report.data.overall + ': ' + report.data.checks.filter((item) => item.status !== 'PASS').map((item) => item.name).join(',');
  });
}

await main().catch((error) => results.push({ id: 'runner', status: 'FAIL', detail: String(error?.message || error).slice(0, 300), ms: 0 }));
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'features.json'), JSON.stringify({ finishedAt: new Date().toISOString(), results }, null, 2));
console.log('PRODUCT_LAB_FEATURES_JSON=' + JSON.stringify(results));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['', '## Functions', '', '| Check | Status | Details |', '|---|---|---|', ...results.map((r) => `| ${r.id} | ${r.status} | ${r.detail.replace(/\|/g, '/')} |`), ''].join('\n'));
process.exitCode = results.some((r) => r.status === 'FAIL') ? 1 : 0;
