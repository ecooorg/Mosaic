import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { installEmergencyDiagnostics } from './emergencyDiagnostics.ts';
import { currentAppRoute } from './platform/appPaths.ts';

installEmergencyDiagnostics();

const path = currentAppRoute();
const isRuntime = path === '/runtime' || path === '/auth/callback' || import.meta.env.VITE_GITHUB_ONLY_PREVIEW === 'true';
const isProject = ['/project', '/project-legacy', '/architect'].some((route) => path === route || path.startsWith(route + '/'));
const isImmoGR = path === '/immogr' || path.startsWith('/immogr/');

const ProjectMode = lazy(() => import('./ProjectMode.tsx'));
const ImmoGR = lazy(() => import('./ImmoGR.tsx'));
const GitHubRuntimePage = lazy(() => import('./GitHubRuntimePage.tsx'));

function ProjectRoot() {
  return <Suspense fallback={<div className="shell"><div className="empty"><h1>BiForge</h1><p>Loading…</p></div></div>}><ProjectMode /></Suspense>;
}
function ImmoGRRoot() {
  return <Suspense fallback={<div className="shell"><div className="empty"><h1>ImmoGR</h1><p>Loading…</p></div></div>}><ImmoGR /></Suspense>;
}
const RuntimeRoot = () => <Suspense fallback={<div className="shell"><div className="empty"><h1>Mosaic</h1><p>Loading GitHub runtime…</p></div></div>}><GitHubRuntimePage /></Suspense>;
const Root = isRuntime ? RuntimeRoot : isImmoGR ? ImmoGRRoot : isProject ? ProjectRoot : App;
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary label={isRuntime ? 'Mosaic Runtime' : isImmoGR ? 'ImmoGR' : isProject ? 'Project' : 'BiForge'}><Root /></ErrorBoundary>
  </React.StrictMode>
);
