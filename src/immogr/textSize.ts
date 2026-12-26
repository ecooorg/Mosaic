// Text size of the ImmoGR page (D-IMMOGR-076). A tablet browser showing the "desktop site" lays the page out wider
// than the screen and shrinks it, so 14 px text looks tiny; the automatic size undoes that.
import { useState } from 'react';

export const TEXT_SIZES = [1, 1.15, 1.3, 1.5] as const;
const KEY = 'immogr-text-size';

export function automaticTextScale(layoutWidth: number, screenWidth: number, touch: boolean): number {
  if (!touch || !screenWidth || layoutWidth <= screenWidth * 1.1) return 1;
  return Math.min(1.5, Math.round((layoutWidth / screenWidth) * 20) / 20);
}

function saved(): string {
  try { const value = localStorage.getItem(KEY) || ''; return (TEXT_SIZES as readonly number[]).includes(Number(value)) ? value : ''; } catch { return ''; }
}

export function useTextSize() {
  const [choice, setChoice] = useState(saved);
  const scale = choice ? Number(choice) : automaticTextScale(window.innerWidth, window.screen.width, window.matchMedia?.('(pointer: coarse)').matches ?? false);
  const choose = (value: string) => {
    setChoice(value);
    try { if (value) localStorage.setItem(KEY, value); else localStorage.removeItem(KEY); } catch { /* private mode: kept until reload */ }
  };
  return { choice, scale, choose };
}
