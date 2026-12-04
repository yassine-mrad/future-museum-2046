import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';

/** Shape of the E2E-only hooks installed by src/app/test-hooks.ts. */
export interface FmHooks {
  peers(): string[];
  status(): string;
  routes(): Promise<Record<string, string>>;
  stats(): Record<string, { sent: number; received: number; rejected: number }>;
  rejected(): number;
  exhibitions(): Array<{ id: string; title: string; description: string; items: unknown[]; contributors: Array<{ name: string }> }>;
  docJSON(): unknown;
  docCanonical(): string;
  records(): { capsules: unknown[]; votes: unknown[]; reactions: unknown[] };
  sendRaw(channel: string, data: unknown): void;
  leave(): Promise<void>;
  join(): Promise<void>;
  flush(): Promise<unknown>;
}
declare global {
  interface Window {
    __fm: FmHooks;
  }
}

export interface Peer {
  page: Page;
  context: BrowserContext;
  name: string;
  /** Every HTTP request body and WebSocket frame this page sent or received, to prove data never left WebRTC. */
  wire: string[];
}

/** Opens the museum in a fresh, isolated browser context (own IndexedDB = own identity) and joins `room`. */
export async function openPeer(context: BrowserContext, room: string, name: string, joinLive = true): Promise<Peer> {
  const page = await context.newPage();
  const wire: string[] = [];
  page.on('request', (r) => wire.push(`HTTP ${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  page.on('websocket', (ws) => {
    ws.on('framesent', (f) => wire.push(`WS> ${ws.url()} ${String(f.payload)}`));
    ws.on('framereceived', (f) => wire.push(`WS< ${ws.url()} ${String(f.payload)}`));
  });
  page.on('console', (m) => { if (m.type() === 'error') console.log(`[${name} console] ${m.text()}`); });
  await page.goto(`/?salon=${room}#/`);
  await page.waitForFunction(() => !!window.__fm);
  if (joinLive) await page.getByRole('button', { name: 'Rejoindre les visiteurs' }).click();
  return { page, context, name, wire };
}

export async function setPseudonym(page: Page, name: string) {
  await page.goto(page.url().replace(/#.*/, '#/donnees'));
  await page.getByLabel('Pseudonyme').fill(name);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
}

export const waitForPeers = (p: Peer, n: number, timeout = 45_000) =>
  expect.poll(() => p.page.evaluate(() => window.__fm.peers().length), { timeout, message: `${p.name} should see ${n} peer(s)` }).toBe(n);

export const roomId = () => `e2e-${Math.random().toString(36).slice(2, 10)}`;

export const test = base.extend<{ room: string }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright fixtures must destructure their first argument
  room: async ({}, use) => use(roomId()),
});
export { expect };
