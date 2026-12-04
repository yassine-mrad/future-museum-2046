/// <reference types="vitest/config" />
import { readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Emits sw.js with the exact list of built files so the whole app works offline after one visit. */
function serviceWorkerManifest(): Plugin {
  return {
    name: 'fm-sw-manifest',
    apply: 'build',
    generateBundle(_, bundle) {
      // Font subsets for scripts the French UI never uses are left to runtime caching (unicode-range loads them on demand).
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'sw.js' && !/-(cyrillic|greek|vietnamese)(-ext)?-wght/.test(f));
      // Small collection covers are precached so collection pages keep their hero offline; other images are cached when first viewed.
      const covers = readdirSync('public/images/covers').filter((f) => f.endsWith('-800.webp')).map((f) => `images/covers/${f}`);
      files.push(...covers);
      const version = Date.now().toString(36);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: swSource(version, ['./', ...files.map((f) => './' + f)]),
      });
    },
  };
}

/** Strict CSP for production builds only (dev needs Vite's inline HMR preamble). */
function contentSecurityPolicy(): Plugin {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // signaling relays only (WebSocket). WebRTC DataChannels are not governed by connect-src.
    "connect-src 'self' wss: ws:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'fm-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`),
  };
}

function swSource(version: string, precache: string[]) {
  return `// Generated at build time. Cache-first app shell; no network API exists to call.
const CACHE = 'fm2046-${version}';
const PRECACHE = ${JSON.stringify(precache)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fm2046-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('./', { ignoreSearch: true, ignoreVary: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
`;
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), contentSecurityPolicy(), serviceWorkerManifest()],
  build: { target: 'es2022', sourcemap: false },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
