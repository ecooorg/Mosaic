// Manual page capture (Owner requirement, docs/AGENTS_IMMOGR.md). Every card that misses something and links to a page
// shows a red banner. The Owner presses it, the listing opens, and the installed helper (public/immogr-helper.user.js)
// saves that page. Where no helper can be installed, the page is copied and pasted. The app never fetches the page itself.
import { useEffect, useRef, useState } from 'react';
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

/** Calls back when a page was saved, here or in another tab. */
export function useCaptureSaved(onSaved: () => void) {
  // Also read again when the Owner returns after pressing a banner, in case nothing announced the save.
  const latest = useRef(onSaved);
  latest.current = onSaved;
  useEffect(() => {
    let pressed = false;
    const run = () => latest.current();
    const press = (event: Event) => { if ((event.target as Element | null)?.closest?.('a[data-immogr-card]')) pressed = true; };
    const back = () => { if (pressed && !document.hidden) { pressed = false; run(); } };
    document.addEventListener('click', press, true);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('immogr-saved', run); // sent by the helper
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    if (channel) channel.onmessage = run;
    return () => { window.removeEventListener('immogr-saved', run); document.removeEventListener('click', press, true); document.removeEventListener('visibilitychange', back); channel?.close(); };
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
const isNoListing = (url: string) => /gwr\.admin\.ch|\/(?:kontakt|contact|ueber-uns|about-us|oeffnungszeiten|team)(?:[\/?#.-]|$)|kontaktinformationen|\/\/(?:www\.)?(?:search\.ch\/tel|local\.ch|opendi|swissyp|moneyhouse)|\.opendi\.|\.pdf(?:[?#]|$)|^https?:\/\/[^\/?#]+\/?$/i.test(url);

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
