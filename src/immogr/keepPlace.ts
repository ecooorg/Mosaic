// A reload comes back to the same view, filters and card (D-IMMOGR-064). Kept for this browser tab only.
import { useEffect, useRef } from 'react';

const KEY = 'immogr-place';

export type Place = { view?: 'registry' | 'candidates'; kinds?: string[]; localities?: string[]; filters?: Record<string, any>; draft?: Record<string, any>; card?: string; top?: number; y?: number };

export function readPlace(): Place {
  try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

function savePlace(patch: Place) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...readPlace(), ...patch })); } catch { /* private mode: nothing is kept */ }
}

/** The first card still on screen: cards can be added above it, so its own position is kept, not only the scroll. */
function position(): Place {
  for (const card of Array.from(document.querySelectorAll<HTMLElement>('[data-card]'))) {
    const box = card.getBoundingClientRect();
    if (box.bottom > 0) return { card: card.dataset.card, top: box.top, y: window.scrollY };
  }
  return { card: undefined, top: undefined, y: window.scrollY };
}

export function useKeepPlace(state: Place, ready: boolean) {
  const saved = useRef(readPlace());
  const restored = useRef(false);
  useEffect(() => { savePlace(state); });
  useEffect(() => {
    // Nothing is written before the old place is back, or the top of a loading page would replace it.
    let timer = 0;
    const save = () => { if (restored.current) savePlace(position()); };
    const later = () => { window.clearTimeout(timer); timer = window.setTimeout(save, 150); };
    window.history.scrollRestoration = 'manual';
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('pagehide', save);
    return () => { window.clearTimeout(timer); window.removeEventListener('scroll', later); window.removeEventListener('pagehide', save); };
  }, []);
  useEffect(() => {
    if (restored.current || !ready) return;
    restored.current = true;
    const { card, top, y } = saved.current;
    const element = card ? Array.from(document.querySelectorAll<HTMLElement>('[data-card]')).find((item) => item.dataset.card === card) : undefined;
    if (element && top != null) window.scrollTo(0, window.scrollY + element.getBoundingClientRect().top - top);
    else if (y) window.scrollTo(0, y);
  }, [ready]);
}
