/** Shared browser API helpers for App and step screens. */
import { errorFromResponse } from './errors.ts';
import { getStoredUiLanguage } from './ui.ts';
import { STAGES, type Step } from './decision.ts';

export async function api(path: string, body: unknown, opts?: { idempotencyKey?: string }) {
  try { if (sessionStorage.getItem('mosaic-guest-mode') === '1') throw new Error('Guest mode is local-only. Sign in with GitHub to use cloud AI and private projects.'); } catch (error) { if (error instanceof Error && error.message.startsWith('Guest mode')) throw error; }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const key = localStorage.getItem('bifurcation_gemini_key_v15') || '';
    const model = localStorage.getItem('bifurcation_gemini_model_v15') || '';
    if (key) headers['x-byok-key'] = key;
    if (model) headers['x-model-preference'] = model;
  } catch {}
  if (opts?.idempotencyKey) {
    headers['x-idempotency-key'] = opts.idempotencyKey;
  }
  const r = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body), credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.success) {
    // Preserve the real provider/server reason. AI failures are handled by runApi
    // as a neutral status message, never by the red global error banner.
    const detail = j?.details?.upstreamMessage ? ` — ${j.details.upstreamMessage}` : '';
    const err = errorFromResponse({ ...j, error: `${j.error || `API error ${r.status}`}${detail}` }, getStoredUiLanguage(), `API error ${r.status}`);
    (err as any).code = j.code;
    (err as any).status = r.status;
    (err as any).retryable = j.retryable;
    throw err;
  }
  const requestId = r.headers.get('x-request-id') || j.requestId || null;
  if (requestId && j.meta && typeof j.meta === 'object') (j.meta as any).requestId = requestId;
  else if (requestId) (j as any).requestId = requestId;
  return j;
}

export const stageIndex = (s: Step) => STAGES.findIndex((x) => x.id === s);

export async function sessionStatus(): Promise<{ authenticated: boolean; required: boolean; projectModeEnabled: boolean }> {
  const r = await fetch('/api/session', { credentials: 'same-origin' });
  const j = await r.json();
  return { authenticated: Boolean(j.authenticated), required: Boolean(j.required), projectModeEnabled: Boolean(j.projectModeEnabled) };
}

export async function loginWithPassword(password: string, remember?: string) {
  const r = await fetch('/api/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, ...(remember ? { remember } : {}) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.success) {
    const error = new Error(j.error || 'Invalid password');
    (error as any).code = j.code;
    (error as any).status = r.status;
    (error as any).requestId = j.requestId || r.headers.get('x-request-id') || null;
    (error as any).stage = j.stage || null;
    if ((error as any).requestId) error.message += ' [diagnostic ID: ' + (error as any).requestId + ']';
    throw error;
  }
}
