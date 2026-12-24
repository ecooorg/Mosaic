import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
/** Read at build time; the root VERSION file is the only version source. */
const appVersion = fs.readFileSync(path.join(rootDir, 'VERSION'), 'utf8').trim();

/**
 * Built pages may only run the application's own scripts (plus Google sign-in for Drive) and only talk to the
 * services Mosaic uses, so an injected script cannot send the session token elsewhere.
 */
const contentSecurityPolicy = () => ({
  name: 'content-security-policy',
  apply: 'build' as const,
  transformIndexHtml: {
    order: 'post' as const,
    handler(html: string) {
      const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
        .map(match => `'sha256-${createHash('sha256').update(match[1]).digest('base64')}'`);
      const services = [process.env.VITE_CLOUDFLARE_API_URL, process.env.VITE_GITHUB_AUTH_BROKER_URL]
        .filter(Boolean).map(value => new URL(value as string).origin);
      const policy = [
        "default-src 'self'",
        ['script-src', "'self'", ...inline, 'https://accounts.google.com/gsi/client'].join(' '),
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https:",
        ['connect-src', "'self'", ...services, 'https://api.github.com', 'https://www.googleapis.com', 'https://accounts.google.com/gsi/'].join(' '),
        "frame-src https://accounts.google.com/gsi/",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ');
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
    },
  },
});

export default defineConfig(() => {
  return {
    base: process.env.VITE_BASE_PATH || '/',
    define: { __APP_VERSION__: JSON.stringify(appVersion) },
    plugins: [react(), tailwindcss(), contentSecurityPolicy()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

