/** Resolve application routes under either the root or a Vite project-site base path. */
export function appPath(path: string): string {
  const base = String(import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const suffix = String(path || '').replace(/^\/+/, '');
  return (base || '') + '/' + suffix;
}

export function currentAppRoute(pathname = window.location.pathname): string {
  const base = String(import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  if (!base || base === '/') return pathname || '/';
  if (pathname === base) return '/';
  return pathname.startsWith(base + '/') ? pathname.slice(base.length) : pathname;
}
