import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createGitHubAppAuth, createGitHubAuthBrokerExchange } from './platform/githubAppAuth';
import { createGitHubTaskRuntimeClient } from './platform/githubTaskRuntime';
import { createGitHubPatAuth, GitHubPatAuthError } from './platform/githubPatAuth';
import { createGitHubDatasetClient } from './platform/githubDatasetClient';
import { appPath } from './platform/appPaths';
import { IMMOGR_LOCALITIES } from '../server/immogr/localities.ts';

type Agent = 'Simple' | 'Expert' | 'Project' | 'ImmoGR';
type ArchiveCard = { id: string; title: string; address: string | null; priceText: string | null; status?: string; evidence?: unknown[] };
type TaskState = {
  status?: string;
  errorCode?: string;
  resultAssetId?: number;
  resultSha256?: string;
};

const taskType = {
  Simple: 'chat.respond',
  Expert: 'expert.respond',
  Project: 'architect.execute',
  ImmoGR: 'immogr.locality-search',
} as const;

export default function GitHubRuntimePage() {
  const clientId = String(import.meta.env.VITE_GITHUB_APP_CLIENT_ID || '');
  const brokerUrl = String(import.meta.env.VITE_GITHUB_AUTH_BROKER_URL || '');
  const redirectUri = new URL(appPath('/auth/callback'), window.location.origin).toString();
  const appMode = Boolean(clientId && brokerUrl);
  const patAuth = useMemo(() => createGitHubPatAuth(), []);
  const [patInput, setPatInput] = useState('');
  const auth = useMemo(() => {
    if (!appMode) return null;
    return createGitHubAppAuth({
      clientId,
      redirectUri,
      exchangeCode: createGitHubAuthBrokerExchange({ brokerUrl }),
    });
  }, [appMode, clientId, brokerUrl, redirectUri]);
  const [session, setSession] = useState<{ userId: string; login: string } | null>(null);
  const [agent, setAgent] = useState<Agent>('Simple');
  const [prompt, setPrompt] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [taskId, setTaskId] = useState('');
  const [taskState, setTaskState] = useState<TaskState | null>(null);
  const [result, setResult] = useState('');
  const [localityId, setLocalityId] = useState('chur');
  const [cards, setCards] = useState<ArchiveCard[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const runtimeRef = useRef<ReturnType<typeof createGitHubTaskRuntimeClient> | null>(null);
  const datasetRef = useRef<ReturnType<typeof createGitHubDatasetClient> | null>(null);
  const [datasetSummary, setDatasetSummary] = useState<{ communes: number; localities: number; properties: number; localityNames: string[] } | null>(null);
  const [datasetBusy, setDatasetBusy] = useState(false);
  const [datasetError, setDatasetError] = useState('');
  const [localityFilter, setLocalityFilter] = useState('');

  const acceptSession = useCallback((value: { userId: string; login: string }) => {
    const token = (appMode ? auth?.getAccessToken() : patAuth.getAccessToken()) || '';
    if (!token) throw new Error('GitHub session token is not available in memory.');
    runtimeRef.current = createGitHubTaskRuntimeClient({ token, ownerGitHubId: value.userId, brokerUrl: appMode ? brokerUrl : undefined });
    datasetRef.current = createGitHubDatasetClient({ token, ownerGitHubId: value.userId });
    setSession(value);
    setError('');
  }, [appMode, auth, patAuth, brokerUrl]);

  async function signInWithToken(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    try {
      const value = await patAuth.signIn(patInput);
      setPatInput('');
      acceptSession(value);
    } catch (cause) {
      setPatInput('');
      setError(cause instanceof GitHubPatAuthError || cause instanceof Error ? cause.message : 'GitHub sign-in failed.');
    }
  }

  useEffect(() => {
    if (!auth) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('code') || params.has('error')) {
      auth.completeLogin(window.location.search)
        .then((value) => {
          window.history.replaceState({}, '', appPath('/runtime'));
          acceptSession(value);
        })
        .catch((cause) => {
          window.history.replaceState({}, '', appPath('/runtime'));
          setError(cause instanceof Error ? cause.message : 'GitHub sign-in failed.');
        });
      return;
    }
    const existing = auth.getSession();
    if (existing) {
      try { acceptSession(existing); } catch (cause) { setError(String((cause as Error)?.message || cause)); }
    }
  }, [auth, acceptSession]);

  const pollTask = useCallback(async (id: string) => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const started = Date.now();
    while (Date.now() - started < 30 * 60 * 1000) {
      try {
        const state = await runtime.getTask(id) as TaskState;
        setTaskState(state);
        if (state.status === 'succeeded') {
          const value = await runtime.getResult(id);
          setResult(value.output);
          const found = (value.data as { cards?: ArchiveCard[] } | undefined)?.cards;
          setCards(Array.isArray(found) ? found.slice(0, 50) : []);
          return;
        }
        if (state.status === 'failed' || state.status === 'cancelled') {
          setError('Task ' + state.status + (state.errorCode ? ' (' + state.errorCode + ')' : '') + '.');
          return;
        }
      } catch {
        // The worker may not have claimed the task record yet. Retry without exposing raw API details.
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    setError('Task is still running. Reopen this page to check its status.');
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const runtime = runtimeRef.current;
    if (!runtime || (agent !== 'ImmoGR' && !prompt.trim()) || busy) return;
    setBusy(true);
    setError('');
    setResult('');
    setCards([]);
    setTaskState(null);
    setTaskId('');
    try {
      const receipt = await runtime.submit({
        taskType: taskType[agent],
        payload: agent === 'ImmoGR'
          ? { localityId, query: prompt.trim().slice(0, 500), limit: 50 }
          : {
            text: prompt.trim(),
            ...(searchQuery.trim() ? { searchQuery: searchQuery.trim() } : {}),
          },
      });
      setTaskId(receipt.taskId);
      await pollTask(receipt.taskId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Task submission failed.');
    } finally {
      setBusy(false);
    }
  }

  async function loadImmoGRReferenceData() {
    const dataset = datasetRef.current;
    if (!dataset || datasetBusy) return;
    setDatasetBusy(true);
    setDatasetError('');
    try {
      const [manifest, communes, localities] = await Promise.all([
        dataset.getManifest(),
        dataset.getTable('immogr_communes'),
        dataset.getTable('immogr_localities'),
      ]);
      const names = localities.rows
        .map((row) => String(row.locality_name || ''))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));
      setDatasetSummary({
        communes: communes.rows.length,
        localities: localities.rows.length,
        properties: manifest.tables.immogr_properties.rows,
        localityNames: names,
      });
    } catch (cause) {
      setDatasetError(cause instanceof Error ? cause.message : 'Private ImmoGR dataset could not be loaded.');
    } finally {
      setDatasetBusy(false);
    }
  }

  function signOut() {
    auth?.clearSession();
    patAuth.clearSession();
    runtimeRef.current = null;
    datasetRef.current = null;
    setDatasetSummary(null);
    setSession(null);
    setTaskId('');
    setTaskState(null);
    setResult('');
    setCards([]);
  }

  return (
    <main className="shell" style={{ maxWidth: 980, margin: '0 auto', padding: '32px 20px' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">MOSAIC · GITHUB-ONLY RUNTIME PREVIEW</div>
          <h1 style={{ margin: '6px 0' }}>Mosaic Workspace</h1>
          <p style={{ margin: 0, opacity: 0.75 }}>Chat, Expert, Architect and ImmoGR archive search through private GitHub Actions workers.</p>
        </div>
        {session ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span>Signed in as <strong>{session.login}</strong></span>
            <button className="ghost" onClick={signOut}>Sign out</button>
          </div>
        ) : null}
      </header>

      {!session && !appMode ? (
        <section className="panel" style={{ marginTop: 24 }}>
          <h2>Connect your GitHub account</h2>
          <p>Paste a fine-grained personal access token limited to the private <strong>Mosaic-data</strong> repository with Contents and Actions read/write. It is kept in memory only, validated against that repository, and discarded when you sign out or close the tab.</p>
          <form onSubmit={signInWithToken} style={{ display: 'grid', gap: 12 }}>
            <input type="password" autoComplete="off" spellCheck={false} value={patInput} onChange={(event) => setPatInput(event.target.value)} placeholder="github_pat_…" aria-label="Fine-grained GitHub token" style={{ width: '100%' }} />
            {error ? <p role="alert">{error}</p> : null}
            <button className="primary" type="submit" disabled={!patInput.trim()}>Sign in</button>
          </form>
        </section>
      ) : !session ? (
        <section className="panel" style={{ marginTop: 24 }}>
          <h2>Connect your GitHub account</h2>
          <p>Sign-in grants access only to the private Mosaic-data repository. Your short-lived user token stays in memory and is not written to browser storage.</p>
          {error ? <p role="alert">{error}</p> : null}
          <button className="primary" disabled={!auth} onClick={async () => {
            try { window.location.assign(await auth!.beginLogin()); }
            catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not start GitHub sign-in.'); }
          }}>Continue with GitHub</button>
        </section>
      ) : (
        <section className="panel" style={{ marginTop: 24 }}>
          <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
            <label>
              Workspace
              <select value={agent} onChange={(event) => setAgent(event.target.value as Agent)} disabled={busy} style={{ display: 'block', width: '100%', marginTop: 6 }}>
                <option>Simple</option><option>Expert</option><option>Project</option><option>ImmoGR</option>
              </select>
            </label>
            {agent === 'ImmoGR' ? (
              <>
                <label>
                  Locality
                  <select value={localityId} onChange={(event) => setLocalityId(event.target.value)} disabled={busy} style={{ display: 'block', width: '100%', marginTop: 6 }}>
                    {IMMOGR_LOCALITIES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label>
                  Archive search terms (optional)
                  <input value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={500} disabled={busy} style={{ display: 'block', width: '100%', marginTop: 6 }} placeholder="Reads the checked-in locality archive only; no external search" />
                </label>
              </>
            ) : (
              <>
                <label>
                  What should Mosaic work on?
                  <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={7} maxLength={100000} required disabled={busy} style={{ display: 'block', width: '100%', marginTop: 6 }} />
                </label>
                <label>
                  Optional web search query
                  <input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} maxLength={1000} disabled={busy} style={{ display: 'block', width: '100%', marginTop: 6 }} placeholder="Uses Serper, then Brave, then Tavily if configured" />
                </label>
              </>
            )}
            <button className="primary" type="submit" disabled={busy || (agent !== 'ImmoGR' && !prompt.trim())}>{busy ? 'Working…' : agent === 'ImmoGR' ? 'Search archive' : 'Send to Mosaic'}</button>
          </form>
          {taskId ? <div style={{ marginTop: 18 }}><strong>Task:</strong> {taskId} · <strong>Status:</strong> {taskState?.status || 'submitted'}</div> : null}
          {error ? <p role="alert" style={{ marginTop: 16 }}>{error}</p> : null}
          {result ? <article style={{ marginTop: 20, whiteSpace: 'pre-wrap' }}><h2>Result</h2>{result}</article> : null}
          {cards.length ? (
            <ul style={{ marginTop: 12 }} data-testid="immogr-archive-cards">
              {cards.map((card) => (
                <li key={card.id}><strong>{card.title}</strong>{card.address ? ' · ' + card.address : ''}{card.priceText ? ' · ' + card.priceText : ''}{card.status ? ' · ' + card.status : ''}</li>
              ))}
            </ul>
          ) : null}
        </section>
      )}
      {session ? (
        <section className="panel" style={{ marginTop: 18 }}>
          <h2>ImmoGR reference data · read only</h2>
          <p>Load public commune and internal locality reference rows from the private verified dataset. Restricted property rows are not downloaded in this view.</p>
          <button className="ghost" onClick={loadImmoGRReferenceData} disabled={datasetBusy}>{datasetBusy ? 'Loading reference data…' : 'Load ImmoGR reference data'}</button>
          {datasetError ? <p role="alert">{datasetError}</p> : null}
          {datasetSummary ? (
            <div style={{ marginTop: 14 }}>
              <p><strong>{datasetSummary.communes}</strong> communes · <strong>{datasetSummary.localities}</strong> localities · <strong>{datasetSummary.properties}</strong> restricted property rows preserved privately</p>
              <label>Filter localities
                <input value={localityFilter} onChange={(event) => setLocalityFilter(event.target.value)} placeholder="Locality name" style={{ display: 'block', width: '100%', marginTop: 6 }} />
              </label>
              <ul>{datasetSummary.localityNames.filter((name) => name.toLowerCase().includes(localityFilter.trim().toLowerCase())).slice(0, 20).map((name) => <li key={name}>{name}</li>)}</ul>
            </div>
          ) : null}
        </section>
      ) : null}
      <footer style={{ marginTop: 24, opacity: 0.65, fontSize: 12 }}>
        This is an initial GitHub-only runtime preview. Project orchestration, ImmoGR and complete feature parity remain under migration.
      </footer>
    </main>
  );
}
