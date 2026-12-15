const baseUrl = String(process.env.IMMOGR_BATCH_BASE_URL || '').replace(/\/$/, '');
const token = String(process.env.IMMOGR_BATCH_RUN_TOKEN || '');
if (!/^https:\/\//i.test(baseUrl) || token.length < 32) {
  console.error('[ImmoGRBatchTrigger] missing or invalid base URL / run token');
  process.exit(2);
}
const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
const start = await fetch(baseUrl + '/api/immogr/process-all/internal', { method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(30000) });
if (!start.ok) {
  console.error('[ImmoGRBatchTrigger] start failed', start.status, (await start.text()).slice(0, 500));
  process.exit(1);
}
const started = await start.json();
console.info('[ImmoGRBatchTrigger] batch accepted', JSON.stringify({ started: started.started, runId: started.progress?.runId, completed: started.progress?.completedLocalities?.length || 0, total: started.totalLocalities }));
const deadline = Date.now() + 48 * 60 * 60 * 1000;
while (Date.now() < deadline) {
  await new Promise(resolve => setTimeout(resolve, 15000));
  const response = await fetch(baseUrl + '/api/immogr/process-all/internal/status', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('BATCH_STATUS_HTTP_' + response.status + ':' + (await response.text()).slice(0, 300));
  const body = await response.json();
  const p = body.progress;
  console.info('[ImmoGRBatchTrigger] progress', JSON.stringify({ status: p?.status, completed: p?.completedLocalities?.length || 0, total: p?.totalLocalities || 45, currentLocality: p?.currentLocality || null, newCards: (p?.results || []).reduce((n, row) => n + Number(row.newCards || 0), 0) }));
  if (p?.status === 'completed') process.exit(0);
  if (p?.status === 'failed') {
    console.error('[ImmoGRBatchTrigger] batch failed', p.error || 'unknown');
    process.exit(1);
  }
}
console.error('[ImmoGRBatchTrigger] timed out while batch continues with durable checkpoints');
process.exit(1);
