import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { installEmergencyDiagnostics } from './emergencyDiagnostics.ts';
import { currentAppRoute } from './platform/appPaths.ts';
import { installCloudflareApiAdapter } from './platform/cloudflareApiAdapter.ts';

// All /api calls go to the Cloudflare Worker, in the published site and in local development.
installCloudflareApiAdapter();

installEmergencyDiagnostics();

const path = currentAppRoute();
const isProject = ['/project', '/project-legacy', '/architect'].some((route) => path === route || path.startsWith(route + '/'));
const isImmoGR = path === '/immogr' || path.startsWith('/immogr/');

const ProjectMode = lazy(() => import('./ProjectMode.tsx'));
const ImmoGR = lazy(() => import('./ImmoGR.tsx'));

function ProjectRoot() {
  return <Suspense fallback={<div className="shell"><div className="empty"><h1>Mosaic</h1><p>Loading…</p></div></div>}><ProjectMode /></Suspense>;
}
function ImmoGRRoot() {
  return <Suspense fallback={<div className="shell"><div className="empty"><h1>ImmoGR</h1><p>Loading…</p></div></div>}><ImmoGR /></Suspense>;
}
const Root = isImmoGR ? ImmoGRRoot : isProject ? ProjectRoot : App;
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary label={isImmoGR ? 'ImmoGR' : isProject ? 'Project'  : 'Mosaic'}><Root /></ErrorBoundary>
  </React.StrictMode>
);
