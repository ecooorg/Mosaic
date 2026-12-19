/** Best-effort server copy of the dialogues kept in the browser, so the nightly backup can store them in GitHub. */
import type { Decision } from './decision.ts';
import { decisionWorkspace } from './decision.ts';

type Remote = { id: string; workspace: string; title: string; updated_at: number };
const pushed = new Map<string, number>();
let remote: Map<string, number> | null = null;

async function loadRemote(): Promise<Map<string, number>> {
  if (remote) return remote;
  const response = await fetch('/api/conversations', { credentials: 'same-origin' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success) throw new Error('conversation list unavailable');
  remote = new Map((body.data as Remote[]).map((row) => [row.id, Number(row.updated_at)]));
  return remote;
}

export async function putConversation(id: string, workspace: string, title: string, updatedAt: number, data: unknown): Promise<void> {
  if ((pushed.get(id) ?? (await loadRemote()).get(id) ?? -1) >= updatedAt) return;
  const response = await fetch('/api/conversations/' + encodeURIComponent(id), {
    method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspace, title, updatedAt, data }),
  });
  if (response.ok) pushed.set(id, updatedAt);
}

/** Pushes new or changed Simple and Expert dialogues. Never throws: a failed copy must not disturb the chat. */
export async function pushDecisions(decisions: Decision[]): Promise<void> {
  try {
    for (const d of decisions) {
      if (!d?.id || !d.updatedAt) continue;
      await putConversation(d.id, decisionWorkspace(d), String(d.title || ''), Number(d.updatedAt), d);
    }
  } catch { /* offline, signed out or server unavailable: the next change retries */ }
}

/** Dialogues that exist on the server but not in this browser (new device, cleared storage). */
export async function pullMissingDecisions(localIds: Set<string>): Promise<Decision[]> {
  try {
    const rows = await fetch('/api/conversations', { credentials: 'same-origin' }).then((r) => r.json());
    if (!rows?.success) return [];
    const missing = (rows.data as Remote[]).filter((row) => !localIds.has(row.id) && (row.workspace === 'simple' || row.workspace === 'expert'));
    const found: Decision[] = [];
    for (const row of missing.slice(0, 50)) {
      const one = await fetch('/api/conversations/' + encodeURIComponent(row.id), { credentials: 'same-origin' }).then((r) => r.json());
      if (one?.success && one.data?.data?.id) found.push(one.data.data as Decision);
    }
    return found;
  } catch { return []; }
}
