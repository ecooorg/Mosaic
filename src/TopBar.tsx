/** The shared top bar for screens outside the chat shell (Project keeps its own richer variant). */
import React, { useEffect, useRef, useState } from 'react';
import { CircleHelp, History as HistoryIcon, MoreHorizontal, Plus } from 'lucide-react';
import { ModeMenu, type AppMode, START_MODE_KEY } from './ModeMenu.tsx';
import { CommitBadge } from './CommitBadge.tsx';
import { UserGuideModal } from './UserGuide.tsx';
import { appPath } from './platform/appPaths.ts';

/** Leave this screen for the chat shell, optionally with a chosen agent or the history panel. */
function openChatShell(mode?: AppMode, history = false) {
  try {
    if (mode) sessionStorage.setItem(START_MODE_KEY, mode);
    else sessionStorage.removeItem(START_MODE_KEY);
    if (history) sessionStorage.setItem('biforge-open-history', '1');
  } catch { /* storage is optional: the chat shell then shows the agent selection */ }
  window.location.href = appPath(mode === 'Project' ? '/project' : '/');
}

export function TopBar(props: { currentLabel: string; onNew: () => void; newTitle: string; children?: React.ReactNode }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLElement>(null);
  // Sticky controls below the bar need its height, which changes when the buttons wrap.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const publish = () => document.documentElement.style.setProperty('--top-bar-height', `${bar.offsetHeight}px`);
    const observer = new ResizeObserver(publish);
    observer.observe(bar); publish();
    return () => { observer.disconnect(); document.documentElement.style.removeProperty('--top-bar-height'); };
  }, []);
  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: Event) => { if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); document.removeEventListener('keydown', onKey); };
  }, [moreOpen]);
  return (
    <>
      <header ref={barRef} className="header" data-testid="top-bar" style={{ justifyContent: 'flex-end' }}>
        <div className="header-actions has-mode">
          <CommitBadge />
          <ModeMenu current="Simple" currentLabel={props.currentLabel} projectEnabled onSelect={(mode) => openChatShell(mode)} onOverview={() => openChatShell()} />
          <button type="button" className="ghost" onClick={props.onNew} title={props.newTitle} aria-label="New"><Plus size={14} /> <span className="lbl">New</span></button>
          <button type="button" className="ghost" onClick={() => openChatShell('Simple', true)} title="Open past conversations on this device" aria-label="History"><HistoryIcon size={14} /> <span className="lbl">History</span></button>
          <div className="hdr-more-wrap" ref={moreRef}>
            <button type="button" className="ghost hdr-more-btn" aria-label="More tools" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)}>
              <MoreHorizontal size={14} /> <span className="lbl">More</span>
            </button>
            <div className={`hdr-secondary${moreOpen ? ' open' : ''}`} role="menu" onClick={() => setMoreOpen(false)}>
              {props.children}
              <button type="button" className="ghost" role="menuitem" data-testid="all-logs-menu-item" onClick={() => void import('./allLogs.ts').then(({ downloadAllLogs }) => downloadAllLogs()).catch((e) => window.alert(String(e?.message || e)))}>All Logs</button>
              <button type="button" className="ghost" role="menuitem" onClick={() => setGuideOpen(true)}><CircleHelp size={14} /> User guide</button>
              <button type="button" className="ghost" role="menuitem" onClick={() => openChatShell('Simple')}>Conversation tools (import, export, saved texts, AI key)</button>
            </div>
          </div>
        </div>
      </header>
      <UserGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}
