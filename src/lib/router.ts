import { useSyncExternalStore } from 'react';

/** Tiny hash router: static hosting friendly (no server rewrites), works offline. */
const getPath = () => decodeURI(location.hash.replace(/^#/, '').split('?')[0] || '/') || '/';

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function usePath(): string {
  return useSyncExternalStore(subscribe, getPath, () => '/');
}

export function navigate(path: string) {
  if (getPath() !== path) location.hash = path;
}

export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    const seg = p[i]!;
    if (seg.startsWith(':')) params[seg.slice(1)] = s[i]!;
    else if (seg !== s[i]) return null;
  }
  return params;
}

export const href = (path: string) => `#${path}`;

/** Query parameters inside the hash, e.g. #/expositions?salle=ia */
export const hashQuery = () => new URLSearchParams(location.hash.split('?')[1] ?? '');

/** Link that opens `path` in the same P2P room (`?salon=` is read at startup by the runtime). */
export const inviteUrl = (roomCode: string, path = '/') =>
  `${location.origin}${location.pathname}?salon=${encodeURIComponent(roomCode)}#${path}`;
