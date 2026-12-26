// Manual page capture (Owner requirement, docs/AGENTS_IMMOGR.md). Every card that misses something and links to a page
// shows a red banner. The Owner presses it, the listing opens, and the installed helper (public/immogr-helper.user.js)
// saves that page. Where no helper can be installed, the page is copied and pasted. The app never fetches the page itself.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { appPath } from '../platform/appPaths.ts';

const CHANNEL = 'immogr-capture';
type Saved = { cardId?: string; fields: Record<string, unknown>; contacts: string[]; removed: boolean; listed?: number; added?: number };

async function save(body: Record<string, unknown>): Promise<Saved> {
  const response = await fetch('/api/immogr/capture', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success) throw new Error(payload.error || 'The page could not be saved (' + response.status + ').');
  return (payload.data || payload) as Saved;
}
function announce() {
  try { const channel = new BroadcastChannel(CHANNEL); channel.postMessage('saved'); channel.close(); } catch { /* the reload button still works */ }
}
// The helper's message between tabs does not arrive in every browser (it did not on the Owner's Android tablet),
// so while a listing loads, the view also asks the server whether its page has been saved.
const awaited = new Map<string, number>();
let poll: number | undefined;
const stopWaiting = (cardId: string) => { awaited.delete(cardId); if (!awaited.size) { window.clearInterval(poll); poll = undefined; } };
const tellCard = (name: 'immogr-saved' | 'immogr-failed', cardId: string) => window.dispatchEvent(new CustomEvent(name, { detail: cardId }));
async function askServer() {
  for (const [cardId, since] of awaited) if (Date.now() - since > 3 * 60 * 1000) { stopWaiting(cardId); tellCard('immogr-failed', cardId); }
  if (!awaited.size) return;
  try {
    const response = await fetch('/api/immogr/capture?cards=' + encodeURIComponent([...awaited.keys()].slice(0, 50).join(',')));
    const payload = await response.json();
    for (const cardId of (payload.captured || []) as string[]) if (awaited.has(cardId)) { stopWaiting(cardId); tellCard('immogr-saved', cardId); }
  } catch { /* asked again in a few seconds */ }
}
function waitFor(cardId: string) {
  awaited.set(cardId, Date.now());
  poll ??= window.setInterval(() => void askServer(), 3000);
}

// Every read fetches the whole list, so a queue of saves is read once, at its end (D-IMMOGR-074): when no page is
// still loading, or ten seconds after the last save, because some tabs never answer.
const READ_AFTER_MS = 4000;
const QUIET_MS = 10_000;
const CHECK_MS = 1000;
export const queueEnded = (stillLoading: number, sinceLastSave: number) => !stillLoading || sinceLastSave >= QUIET_MS;

/** Calls back when a page was saved, here or in another tab. */
export function useCaptureSaved(onSaved: () => void) {
  // Also read again when the Owner returns after pressing a banner, in case nothing announced the save.
  const latest = useRef(onSaved);
  latest.current = onSaved;
  useEffect(() => {
    let pressed = false, soon: number | undefined;
    const run = () => {
      const last = Date.now();
      const read = () => {
        if (queueEnded(awaited.size, Date.now() - last)) latest.current();
        else soon = window.setTimeout(read, CHECK_MS);
      };
      window.clearTimeout(soon);
      soon = window.setTimeout(read, READ_AFTER_MS);
    };
    const press = (event: Event) => { if ((event.target as Element | null)?.closest?.('a[data-immogr-card]')) pressed = true; };
    const back = () => { if (pressed && !document.hidden) { pressed = false; run(); } };
    document.addEventListener('click', press, true);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('immogr-saved', run); // sent by the helper
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    if (channel) channel.onmessage = run;
    return () => { window.clearTimeout(soon); window.removeEventListener('immogr-saved', run); document.removeEventListener('click', press, true); document.removeEventListener('visibilitychange', back); channel?.close(); };
  }, []);
}
export function summary(saved: Saved): string {
  if (saved.removed) return 'Marked as removed.';
  if (saved.listed) return 'List parsed: ' + saved.listed + ' listings, ' + saved.added + ' new candidates.';
  const names: Record<string, string> = { rooms: 'rooms', askingRentCHF: 'rent CHF', areaSqm: 'area m²', address: 'address' };
  const found = Object.entries(names).filter(([key]) => saved.fields[key] != null).map(([key, label]) => label + ' ' + String(saved.fields[key]));
  if (saved.contacts.length) found.push('contacts ' + saved.contacts.join(', '));
  return found.length ? 'Saved: ' + found.join(' · ') : 'Page saved. No new fields were recognised in it.';
}

// Version 4 loads in the background; 5 also reads the single links of a list; 6 keeps a page it cannot read there.
const HELPER_VERSION = 6;
const BACKGROUND_VERSION = 4;
const helperVersion = () => Number(document.documentElement.dataset.immogrHelper || 0);

/** How to install the helper, once on each device. */
export function HelperSetup() {
  const [version, setVersion] = useState(0);
  // The helper marks the page when it runs here.
  useEffect(() => { const timer = setTimeout(() => setVersion(helperVersion()), 800); return () => clearTimeout(timer); }, []);
  const update = <a href={appPath('/immogr-helper.user.js')} target="_blank" rel="noopener noreferrer">Update the helper</a>;
  if (version >= HELPER_VERSION) return <p data-testid="immogr-helper-setup" style={{ margin: '0 0 14px', color: '#188038', fontWeight: 700 }}>Helper installed: press red banners one after another. Each listing loads in the background and its card updates here. {update}</p>;
  if (version) return <p data-testid="immogr-helper-setup" style={{ margin: '0 0 14px', padding: 12, border: '2px solid #c5221f', borderRadius: 10, color: '#c5221f', fontWeight: 700 }}>Your helper is old. {update}, press “Update” and reload this page.</p>;
  return <details data-testid="immogr-helper-setup" style={{ margin: '0 0 14px', padding: 12, border: '2px solid #c5221f', borderRadius: 10 }}>
    <summary><strong style={{ color: '#c5221f' }}>Install the ImmoGR helper (once on each device)</strong></summary>
    <p>1. Add the <a href="https://www.tampermonkey.net/" target="_blank" rel="noopener noreferrer">Tampermonkey</a> extension to your browser. In Chrome or Edge also switch on “Allow user scripts” in the extension’s details.</p>
    <p>2. Open <a href={appPath('/immogr-helper.user.js')} target="_blank" rel="noopener noreferrer"><strong>Install the helper</strong></a> and press “Install”. Then reload this page.</p>
    <p style={{ marginBottom: 0 }}>The helper reads only a listing you opened with a red banner. Without it, use “Paste the page” on the card.</p>
  </details>;
}

// A list of results describes many flats: it is parsed into its entries, never saved as this card's page.
// Portal searches are not offered at all; the lists of holiday and municipal sites are offered for parsing.
const isResultsPage = (url: string) => !/\d{5,}|apartmentUid|[?&]id=/i.test(url)
  && /matching-list|trefferliste|marktplatz|\/(?:mieten|kaufen|louer|affittare|rent|buy)(?:[/?]|$)|\/(?:city|ort)-/i.test(url);
const isSiteList = (url: string) => !/\d{5,}|[0-9a-f]{32}/i.test(url)
  && /\/(?:ferienwohnung|holiday-rentals|location-vacances|appartamenti-vacanza)\/[^/?#]+\/?(?:[?#]|$)|mieten-gemeinde|\/ukv\/?$/i.test(url);
export const isListLink = (url: string) => isResultsPage(url) || isSiteList(url);
// The page of one holiday flat, which a card may hold next to the list that names it.
const OWN_PAGE = /\/(?:beherbergung|lodging|uebersicht-unterkuenfte|ubersicht-accommodation)\/[^/?#]+|\/(?:ferienwohnung|holiday-rentals)\/[^/?#]+\/[^/?#]+-[0-9a-f]{32}/i;

// The building register, contact pages, directories, documents and homepages describe no object: no banner for them.
const isNoListing = (url: string) => /gwr\.admin\.ch|\/(?:kontakt|contact|ueber-uns|about-us|oeffnungszeiten|team)(?:[\/?#.-]|$)|kontaktinformationen|\/\/(?:www\.)?(?:search\.ch\/tel|local\.ch|opendi|swissyp|moneyhouse)|\.opendi\.|\/\/(?:www\.)?expydoc\.com|immoyou\.ch\/mieten-gemeinde-landquart|\.pdf(?:[?#]|$)|^https?:\/\/[^\/?#]+\/?$/i.test(url);

/** The page to open: one numbered listing is better than a list of results; among equals the given order holds. */
export function captureAddress(addresses: unknown[]): string {
  const web = addresses.map((value) => String(value || '')).filter((value) => /^https?:\/\//i.test(value) && !isNoListing(value));
  const chosen = web.find((value) => /\d{6,}\/?(?:[?#]|$)/.test(value)) || web.find((value) => !isResultsPage(value)) || '';
  return (isSiteList(chosen) && web.find((value) => OWN_PAGE.test(value))) || chosen;
}

/** The red banner of one card. */
export function CaptureBanner({ cardId, url }: { cardId: string; url: string }) {
  const [state, setState] = useState<'' | 'loading' | 'saved' | 'failed'>('');
  useEffect(() => {
    const on = (next: 'saved' | 'failed') => (event: Event) => { if ((event as CustomEvent).detail === cardId) { stopWaiting(cardId); setState(next); } };
    const saved = on('saved'), failed = on('failed');
    window.addEventListener('immogr-saved', saved);
    window.addEventListener('immogr-failed', failed);
    return () => { window.removeEventListener('immogr-saved', saved); window.removeEventListener('immogr-failed', failed); };
  }, [cardId]);
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [status, setStatus] = useState(''), [busy, setBusy] = useState(false);
  const send = (body: Record<string, unknown>) => {
    setBusy(true);
    save({ cardId, url, ...body })
      .then((saved) => { setStatus(summary(saved)); setText(''); setState('saved'); announce(); })
      .catch((error: Error) => setStatus(error.message))
      .finally(() => setBusy(false));
  };
  // The banner goes the moment the page is saved; the card's own fields follow when it has been read again.
  if (state === 'saved') return <p data-testid="immogr-capture-saved" role="status" style={{ margin: '0 0 8px', color: '#188038', fontWeight: 700 }}>✓ Saved — updating the card… {status}</p>;
  const label = state === 'loading' ? 'LOADING… you can press the next one' : state === 'failed' ? 'NOT LOADED — press to try again' : isListLink(url) ? 'PARSE THE LIST — open the list' : 'LOAD THE DATA — open the listing';
  return <div data-testid="immogr-capture" style={{ margin: '0 0 8px' }}>
    <a data-testid="immogr-capture-banner" data-immogr-card={cardId} href={url} target="_blank" rel="noopener noreferrer" onClick={() => { setOpen(false); if (helperVersion() >= BACKGROUND_VERSION) { setState('loading'); waitFor(cardId); } }} style={{ display: 'block', padding: '10px 12px', borderRadius: 8, background: '#c5221f', opacity: state === 'loading' ? 0.55 : 1, color: '#fff', fontWeight: 800, textAlign: 'center', textDecoration: 'none' }}>
      {label}
    </a>
    {!open && <button type="button" onClick={() => setOpen(true)} style={{ marginTop: 4 }}>Paste the page</button>}
    {open && <div style={{ marginTop: 6 }}>
      <textarea aria-label="Copied listing page" value={text} onChange={(event) => setText(event.target.value)} placeholder="Select all on the listing page, copy, and paste here" rows={3} style={{ width: '100%', boxSizing: 'border-box' }} />
      <button type="button" disabled={busy || !text.trim()} onClick={() => send({ text })}>Save the pasted page</button>{' '}
      <button type="button" disabled={busy} onClick={() => send({ removed: true })}>Listing no longer exists</button>
    </div>}
    {status && <p role="status" style={{ margin: '6px 0 0', fontWeight: 700 }}>{status}</p>}
  </div>;
}

// “Next 20”: the next red banners of the open view are all pressed at once for the Owner. The installed helper
// opens each in a background tab; without it a browser would block the tabs, so nothing is pressed.
export const BATCH_SIZE = 20;
const TRIED_KEY = 'immogr-batch-tried';
// A page that failed stays with the helper this long.
const HELPER_HOLDS_MS = 10 * 60 * 1000;
// Some tabs never answer (a moved page, a tab the browser put to sleep): the run ends ten seconds after the last
// saved page, or after a minute when none is saved.
const FIRST_SAVE_MS = 60 * 1000;
const AFTER_SAVE_MS = 10 * 1000;
export type BatchItem = { id: string; url: string };

/** The helper tells pages apart by listing number, else by site and path: two alike must not load together. */
export function batchKey(url: string): string {
  const number = /(\d{6,})\/?(?:[?#]|$)/.exec(url);
  if (number) return number[1];
  try { const page = new URL(url); return page.hostname.split('.').slice(-2).join('.') + page.pathname.replace(/\/+$/, ''); } catch { return url; }
}
/** The next banners not yet tried, in the order shown; a page like one already taken waits for a later press. */
export function pickBatch(shown: BatchItem[], tried: Set<string>, held = new Set<string>(), limit = BATCH_SIZE): BatchItem[] {
  const ids = new Set(tried), keys = new Set(held);
  const picked: BatchItem[] = [];
  for (const item of shown) {
    const key = batchKey(item.url);
    if (picked.length === limit) break;
    if (ids.has(item.id) || keys.has(key)) continue;
    ids.add(item.id);
    keys.add(key);
    picked.push(item);
  }
  return picked;
}
const readTried = (): Set<string> => { try { return new Set<string>(JSON.parse(sessionStorage.getItem(TRIED_KEY) || '[]')); } catch { return new Set(); } };
const writeTried = (tried: Set<string>) => { try { sessionStorage.setItem(TRIED_KEY, JSON.stringify([...tried])); } catch { /* kept for this view only */ } };
const bannerSelector = 'a[data-testid="immogr-capture-banner"]';

/** The button in the top row. Give it the open view as its key: changing the view starts it afresh. */
export function NextBatch({ style, onStatus: setStatus }: { style: CSSProperties; onStatus: (text: string) => void }) {
  const [running, setRunning] = useState(false);
  const run = useRef({ active: new Map<string, string>(), failedAt: new Map<string, number>(), saved: 0, failed: 0, total: 0, tried: readTried() });

  const timer = useRef<number | undefined>(undefined);
  const counts = () => run.current.saved + ' saved' + (run.current.failed ? ', ' + run.current.failed + ' not loaded' : '');
  const end = () => {
    window.clearTimeout(timer.current);
    const state = run.current, silent = state.active.size;
    // An unanswered page stays with the helper, so no page like it is opened for a while.
    for (const key of state.active.values()) state.failedAt.set(key, Date.now());
    state.active.clear();
    setRunning(false);
    setStatus('Done: ' + counts() + (silent ? ', ' + silent + ' did not answer' : '') + '.');
  };
  const wait = (time: number) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(end, time); };
  const report = () => {
    const state = run.current;
    if (!state.active.size) end();
    else setStatus('Loading ' + state.total + ' pages: ' + counts() + '.');
  };

  useEffect(() => {
    const on = (saved: boolean) => (event: Event) => {
      const state = run.current, id = String((event as CustomEvent).detail), key = state.active.get(id);
      if (key === undefined) return;
      state.active.delete(id);
      if (saved) state.saved += 1; else { state.failed += 1; state.failedAt.set(key, Date.now()); }
      if (saved) wait(AFTER_SAVE_MS);
      report();
    };
    const saved = on(true), failed = on(false);
    window.addEventListener('immogr-saved', saved);
    window.addEventListener('immogr-failed', failed);
    return () => { window.clearTimeout(timer.current); window.removeEventListener('immogr-saved', saved); window.removeEventListener('immogr-failed', failed); };
  }, []);

  const start = () => {
    if (running) return;
    if (helperVersion() < BACKGROUND_VERSION) { setStatus('Install or update the ImmoGR helper first (below): without it the pages cannot load in the background.'); return; }
    const state = run.current;
    const banners = new Map<string, HTMLAnchorElement>();
    for (const a of document.querySelectorAll<HTMLAnchorElement>(bannerSelector)) banners.set(a.dataset.immogrCard || '', a);
    const shown = [...banners].map(([id, a]) => ({ id, url: a.href }));
    const held = new Set([...state.failedAt].filter(([, at]) => Date.now() - at < HELPER_HOLDS_MS).map(([key]) => key));
    const next = pickBatch(shown, state.tried, held);
    if (!next.length) {
      setStatus(shown.length ? 'Every red banner here has been tried. Press again to try them once more.' : 'No red banners here.');
      for (const item of shown) state.tried.delete(item.id);
      writeTried(state.tried);
      return;
    }
    Object.assign(state, { active: new Map(next.map((item) => [item.id, batchKey(item.url)])), saved: 0, failed: 0, total: next.length });
    for (const item of next) state.tried.add(item.id);
    writeTried(state.tried);
    setRunning(true);
    wait(FIRST_SAVE_MS);
    report();
    for (const item of next) banners.get(item.id)?.click();
  };

  // Not “disabled”: the page styles such a button like its neighbours, and the grey must show that it is working.
  return <button type="button" data-testid="immogr-next-batch" onClick={start} aria-busy={running} style={{ ...style, background: running ? '#9aa7b4' : '#c5221f', border: '1px solid ' + (running ? '#9aa7b4' : '#c5221f'), color: '#fff', cursor: running ? 'wait' : 'pointer' }}>Next {BATCH_SIZE}</button>;
}
