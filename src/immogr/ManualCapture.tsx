// Manual page capture (Owner requirement, docs/AGENTS_IMMOGR.md). Every card that misses something and links to a page
// shows a red banner. The Owner presses it, the listing opens, and the installed helper (public/immogr-helper.user.js)
// saves that page. Where no helper can be installed, the page is copied and pasted. The app never fetches the page itself.
import { useEffect, useRef, useState } from 'react';
import { appPath } from '../platform/appPaths.ts';

const CHANNEL = 'immogr-capture';
type Saved = { cardId?: string; fields: Record<string, unknown>; contacts: string[]; removed: boolean };

async function save(body: Record<string, unknown>): Promise<Saved> {
  const response = await fetch('/api/immogr/capture', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success) throw new Error(payload.error || 'The page could not be saved (' + response.status + ').');
  return (payload.data || payload) as Saved;
}
function announce() {
  try { const channel = new BroadcastChannel(CHANNEL); channel.postMessage('saved'); channel.close(); } catch { /* the reload button still works */ }
}
/** Calls back when a page was saved, here or in another tab. */
export function useCaptureSaved(onSaved: () => void) {
  const latest = useRef(onSaved);
  latest.current = onSaved;
  useEffect(() => {
    const run = () => latest.current();
    window.addEventListener('immogr-saved', run); // sent by the helper
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    if (channel) channel.onmessage = run;
    return () => { window.removeEventListener('immogr-saved', run); channel?.close(); };
  }, []);
}
export function summary(saved: Saved): string {
  if (saved.removed) return 'Marked as removed.';
  const names: Record<string, string> = { rooms: 'rooms', askingRentCHF: 'rent CHF', areaSqm: 'area m²', address: 'address' };
  const found = Object.entries(names).filter(([key]) => saved.fields[key] != null).map(([key, label]) => label + ' ' + String(saved.fields[key]));
  if (saved.contacts.length) found.push('contacts ' + saved.contacts.join(', '));
  return found.length ? 'Saved: ' + found.join(' · ') : 'Page saved. No new fields were recognised in it.';
}

/** How to install the helper, once on each device. */
export function HelperSetup() {
  const [installed, setInstalled] = useState(false);
  // The helper marks the page when it runs here.
  useEffect(() => { const timer = setTimeout(() => setInstalled(document.documentElement.dataset.immogrHelper === '1'), 800); return () => clearTimeout(timer); }, []);
  if (installed) return <p data-testid="immogr-helper-setup" style={{ margin: '0 0 14px', color: '#188038', fontWeight: 700 }}>Helper installed: press a red banner and the listing is saved by itself. <a href={appPath('/immogr-helper.user.js')} target="_blank" rel="noopener noreferrer">Update the helper</a></p>;
  return <details data-testid="immogr-helper-setup" style={{ margin: '0 0 14px', padding: 12, border: '2px solid #c5221f', borderRadius: 10 }}>
    <summary><strong style={{ color: '#c5221f' }}>Install the ImmoGR helper (once on each device)</strong></summary>
    <p>1. Add the <a href="https://www.tampermonkey.net/" target="_blank" rel="noopener noreferrer">Tampermonkey</a> extension to your browser. In Chrome or Edge also switch on “Allow user scripts” in the extension’s details.</p>
    <p>2. Open <a href={appPath('/immogr-helper.user.js')} target="_blank" rel="noopener noreferrer"><strong>Install the helper</strong></a> and press “Install”. Then reload this page.</p>
    <p style={{ marginBottom: 0 }}>The helper reads only a listing you opened with a red banner. Without it, use “Paste the page” on the card.</p>
  </details>;
}

// A list of results describes many flats; saving it would put another flat's data on the card.
const isResultsPage = (url: string) => !/\d{5,}|apartmentUid|[?&]id=/i.test(url)
  && /matching-list|trefferliste|marktplatz|\/(?:mieten|kaufen|louer|affittare|rent|buy)(?:[/?]|$)|\/(?:city|ort)-/i.test(url);

/** The page to open: one numbered listing is better than a list of results; among equals the given order holds. */
export function captureAddress(addresses: unknown[]): string {
  const web = addresses.map((value) => String(value || '')).filter((value) => /^https?:\/\//i.test(value));
  return web.find((value) => /\d{6,}\/?(?:[?#]|$)/.test(value)) || web.find((value) => !isResultsPage(value)) || '';
}

/** The red banner of one card. */
export function CaptureBanner({ cardId, url }: { cardId: string; url: string }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [status, setStatus] = useState(''), [busy, setBusy] = useState(false);
  const send = (body: Record<string, unknown>) => {
    setBusy(true);
    save({ cardId, url, ...body })
      .then((saved) => { setStatus(summary(saved)); setText(''); announce(); })
      .catch((error: Error) => setStatus(error.message))
      .finally(() => setBusy(false));
  };
  return <div data-testid="immogr-capture" style={{ margin: '0 0 8px' }}>
    <a data-testid="immogr-capture-banner" data-immogr-card={cardId} href={url} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)} style={{ display: 'block', padding: '10px 12px', borderRadius: 8, background: '#c5221f', color: '#fff', fontWeight: 800, textAlign: 'center', textDecoration: 'none' }}>
      LOAD THE DATA — open the listing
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
