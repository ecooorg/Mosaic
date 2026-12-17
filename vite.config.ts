import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const rootPackageJson = path.join(rootDir, 'package.json');

/** The browser bundle gets only package.json version/patch, never scripts or other fields. */
const VIRTUAL_PACKAGE = '\0version-only-package-json';
const versionOnlyPackageJson = () => ({
  name: 'version-only-package-json',
  enforce: 'pre' as const,
  async resolveId(this: any, source: string, importer?: string, options?: any) {
    if (!source.endsWith('package.json')) return null;
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
    return resolved && path.normalize(resolved.id) === rootPackageJson ? VIRTUAL_PACKAGE : null;
  },
  load(id: string) {
    if (id !== VIRTUAL_PACKAGE) return null;
    const { version, patch } = JSON.parse(fs.readFileSync(rootPackageJson, 'utf8'));
    return `export default ${JSON.stringify({ version, patch })};`;
  },
});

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
    plugins: [versionOnlyPackageJson(), react(), tailwindcss(), contentSecurityPolicy()],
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

