import { groupCandidateCards } from '../../cloudflare/worker/immogr-fields.js';
import { leadRowToCard } from '../../cloudflare/worker/immogr-leads.js';

// The Worker has only a few milliseconds of processor time per request, so it hands out the stored rows in pages and
// the cards are put together here, by the same functions the Worker itself would use.
type Row = Record<string, any>;
export type CandidatePage = { success?: boolean; error?: string; candidates?: any[]; leads?: Row[]; captures?: Row[]; nextOffset?: number | null };

export async function collectCandidates(readPage: (offset: number) => Promise<CandidatePage>): Promise<any[]> {
  const leads = new Map<string, Row>(), captures: Row[] = [];
  let offset = 0;
  for (let page = 0; page < 500; page++) {
    const body = await readPage(offset);
    // A server that already answers with cards needs no assembling.
    if (Array.isArray(body.candidates)) return body.candidates;
    if (!body.success || !Array.isArray(body.leads)) throw new Error(body.error || 'The candidate catalogue could not be read.');
    for (const row of body.leads) leads.set(String(row.id), row);
    captures.push(...(body.captures || []));
    if (body.nextOffset == null) {
      const newest = (a: Row, b: Row) => String(b.discovered_at).localeCompare(String(a.discovered_at))
        || String(b.last_seen_at).localeCompare(String(a.last_seen_at)) || String(a.id).localeCompare(String(b.id));
      return groupCandidateCards([...leads.values()].sort(newest).map(leadRowToCard), captures);
    }
    if (body.nextOffset <= offset) throw new Error('Invalid candidate page cursor.');
    offset = body.nextOffset;
  }
  throw new Error('The candidate catalogue exceeded the maximum number of pages.');
}
