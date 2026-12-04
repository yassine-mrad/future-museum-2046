/**
 * REAL peer-to-peer tests: two independent browser contexts, real WebRTC DataChannels.
 * The only server involved is the local signaling relay (encrypted SDP/ICE). Scenario 2 checks
 * that no museum content ever appears in any HTTP request or WebSocket frame.
 */
import { expect, openPeer, setPseudonym, test, waitForPeers, type Peer } from './fixtures';

async function createExhibition(p: Peer, title: string, description = '') {
  await p.page.goto(p.page.url().replace(/#.*/, '#/expositions'));
  await p.page.getByLabel('Titre', { exact: true }).fill(title);
  await p.page.getByLabel('Présentation').fill(description);
  await p.page.getByRole('button', { name: 'Créer une exposition' }).click();
  await expect(p.page.getByLabel('Titre', { exact: true })).toHaveValue(title);
  return p.page.url().split('/expositions/')[1]!;
}

test.describe('Real P2P between two browsers', () => {
  test('1-4, 6: discovery, direct sync both ways, concurrent edits converge, refresh keeps data', async ({ browser, room }) => {
    const A = await openPeer(await browser.newContext(), room, 'A');
    const B = await openPeer(await browser.newContext(), room, 'B');
    await setPseudonym(A.page, 'Ada');
    await setPseudonym(B.page, 'Bao');

    // 1. both discover each other
    await waitForPeers(A, 1);
    await waitForPeers(B, 1);
    await expect(A.page.getByTestId('live-badge')).toHaveAttribute('data-peers', '1');

    // 2. A creates an exhibition, B receives it — and the content never crosses a server
    const marker = `Océans-${Math.random().toString(36).slice(2, 8)}`;
    const id = await createExhibition(A, marker, 'Une exposition née dans le navigateur A');
    await B.page.goto(B.page.url().replace(/#.*/, '#/expositions'));
    await expect(B.page.getByRole('link', { name: marker })).toBeVisible();
    const leaks = [...A.wire, ...B.wire].filter((w) => w.includes(marker) || w.includes(encodeURIComponent(marker)));
    expect(leaks, 'museum content must not appear in any HTTP/WebSocket traffic').toEqual([]);
    const routes = await A.page.evaluate(() => window.__fm.routes());
    console.log('[evidence] WebRTC route seen by A:', routes);
    expect(Object.values(routes).every((r) => ['host', 'srflx', 'prflx', 'relay', 'unknown'].includes(r))).toBe(true);

    // 3. B edits, A receives
    await B.page.getByRole('link', { name: marker }).click();
    const bTitle = B.page.getByLabel('Titre', { exact: true });
    await bTitle.fill(`${marker} vivants`);
    await bTitle.blur();
    await A.page.goto(A.page.url().replace(/#.*/, `#/expositions/${id}`));
    await expect(A.page.getByLabel('Titre', { exact: true })).toHaveValue(`${marker} vivants`);
    await expect(A.page.getByTestId('exhibition-log')).toContainText('Bao');

    // 4. concurrent edits on both sides, at the same time
    await Promise.all([
      A.page.getByLabel('Présentation').evaluate((el: HTMLTextAreaElement) => { el.value = `ALPHA ${el.value}`; el.dispatchEvent(new Event('input', { bubbles: true })); }),
      B.page.getByLabel('Présentation').evaluate((el: HTMLTextAreaElement) => { el.value = `${el.value} OMEGA`; el.dispatchEvent(new Event('input', { bubbles: true })); }),
    ]);
    await A.page.getByRole('heading', { name: /pièce/ }).scrollIntoViewIfNeeded();
    await Promise.all([
      A.page.getByLabel('Choisir une découverte', { exact: true }).selectOption('alphafold').then(() => A.page.getByRole('button', { name: 'Ajouter' }).first().click()),
      B.page.getByLabel('Choisir une découverte', { exact: true }).selectOption('jwst').then(() => B.page.getByRole('button', { name: 'Ajouter' }).first().click()),
    ]);
    await expect.poll(async () => {
      const [a, b] = await Promise.all([A.page.evaluate(() => window.__fm.docCanonical()), B.page.evaluate(() => window.__fm.docCanonical())]);
      return a === b;
    }, { timeout: 20_000, message: 'both documents converge' }).toBe(true);
    const final = await A.page.evaluate((i) => window.__fm.exhibitions().find((e) => e.id === i), id);
    expect(final?.description).toContain('ALPHA');
    expect(final?.description).toContain('OMEGA');
    expect(final?.items).toHaveLength(2);
    await A.page.screenshot({ path: 'test-results/evidence-exhibition-A.png', fullPage: true });
    await B.page.screenshot({ path: 'test-results/evidence-exhibition-B.png', fullPage: true });

    // 6. a refresh keeps local data, even with no peer around
    await B.context.close();
    await A.page.evaluate(() => window.__fm.flush());
    await A.page.reload();
    await A.page.waitForFunction(() => !!window.__fm);
    await expect(A.page.getByLabel('Titre', { exact: true })).toHaveValue(`${marker} vivants`);
    expect((await A.page.evaluate(() => window.__fm.exhibitions())).find((e) => e.id === id)?.items).toHaveLength(2);
    await A.context.close();
  });

  test('8-9: disconnection is shown, reconnection syncs what was missed', async ({ browser, room }) => {
    const A = await openPeer(await browser.newContext(), room, 'A');
    const B = await openPeer(await browser.newContext(), room, 'B');
    await waitForPeers(A, 1);
    const id = await createExhibition(A, 'Mémoire partagée');
    await expect.poll(() => B.page.evaluate(() => window.__fm.exhibitions().length)).toBe(1);

    // 8. B leaves: A shows the departure
    await B.page.evaluate(() => window.__fm.leave());
    await waitForPeers(A, 0);
    await expect(A.page.getByTestId('live-badge')).toHaveAttribute('data-peers', '0');
    await expect(B.page.getByTestId('live-badge')).toHaveAttribute('data-status', 'off');

    // while B is away, A keeps editing; B records a vote offline
    await A.page.getByLabel('Titre', { exact: true }).fill('Mémoire partagée, chapitre 2');
    await A.page.getByLabel('Titre', { exact: true }).blur();
    await B.page.goto(B.page.url().replace(/#.*/, '#/decouvertes/crispr-cas9'));
    await B.page.getByRole('button', { name: 'Voter pour son impact' }).click();
    await B.page.goto(B.page.url().replace(/#.*/, '#/reseau'));
    await expect(B.page.getByTestId('sync-status')).toContainText('sans visiteur connecté');

    // 9. B comes back: both directions catch up through the state-vector handshake
    await B.page.evaluate(() => window.__fm.join());
    await waitForPeers(B, 1);
    await expect.poll(() => B.page.evaluate((i) => window.__fm.exhibitions().find((e) => e.id === i)?.title, id)).toBe('Mémoire partagée, chapitre 2');
    await expect.poll(() => A.page.evaluate(() => window.__fm.records().votes.length)).toBe(1);
    await expect(B.page.getByTestId('sync-status')).not.toContainText('sans visiteur connecté');
    await A.context.close();
    await B.context.close();
  });

  test('10: malformed and hostile peer messages are rejected; valid traffic continues', async ({ browser, room }) => {
    const A = await openPeer(await browser.newContext(), room, 'A');
    const B = await openPeer(await browser.newContext(), room, 'B');
    await waitForPeers(A, 1);
    await waitForPeers(B, 1);
    const before = await A.page.evaluate(() => JSON.stringify(window.__fm.docJSON()));

    await B.page.evaluate(() => {
      const fm = window.__fm;
      fm.sendRaw('doc-up', [255, 255, 255, 7, 1]);                                   // not a Yjs update
      fm.sendRaw('rec', { v: 1, t: 'push', records: [{ kind: 'vote', v: 1, id: 'x', discoveryId: 'nope', voterKey: 'y', createdAt: 1 }] });
      fm.sendRaw('rec', { v: 2, t: 'have', ids: [] });                                 // wrong protocol version
      fm.sendRaw('presence', { v: 1, name: '<img src=x onerror=alert(1)>' });           // missing fields
      fm.sendRaw('tour', { v: 1, t: 'step', tourId: 'not-a-uuid', step: { kind: 'end' }, seq: 1 });
      fm.sendRaw('presence', 'x'.repeat(10_000));                                      // oversized
    });
    await expect.poll(() => A.page.evaluate(() => window.__fm.rejected()), { message: 'A counts rejected messages' }).toBeGreaterThanOrEqual(5);
    expect(await A.page.evaluate(() => JSON.stringify(window.__fm.docJSON()))).toBe(before);
    expect(await A.page.evaluate(() => window.__fm.records().votes.length)).toBe(0);
    await expect(A.page.locator('img[src="x"]')).toHaveCount(0);

    // valid traffic still flows
    await createExhibition(B, 'Toujours debout');
    await expect.poll(() => A.page.evaluate(() => window.__fm.exhibitions().map((e) => e.title))).toContain('Toujours debout');
    await A.page.goto(A.page.url().replace(/#.*/, '#/reseau'));
    await expect(A.page.getByTestId('stats-table')).toBeVisible();
    await A.page.screenshot({ path: 'test-results/evidence-network-A.png', fullPage: true });
    await A.context.close();
    await B.context.close();
  });

  test('capsules, votes, presence and a guided tour travel between peers', async ({ browser, room }) => {
    const A = await openPeer(await browser.newContext(), room, 'A');
    const B = await openPeer(await browser.newContext(), room, 'B');
    await setPseudonym(A.page, 'Guide Ada');
    await setPseudonym(B.page, 'Bao');
    await waitForPeers(A, 1);

    // presence: A sees B's pseudonym and location
    await A.page.goto(A.page.url().replace(/#.*/, '#/reseau'));
    await expect(A.page.getByTestId('peer-list')).toContainText('Bao');

    // capsule from A appears at B; B reacts; reaction comes back to A
    await A.page.goto(A.page.url().replace(/#.*/, '#/capsules'));
    await A.page.getByLabel('Votre message').fill('J’espère que la technologie rapproche les gens.');
    await A.page.getByRole('button', { name: 'Déposer le message' }).click();
    await B.page.goto(B.page.url().replace(/#.*/, '#/capsules'));
    await expect(B.page.getByTestId('capsule-list')).toContainText('rapproche les gens');
    await B.page.getByRole('button', { name: /^Espoir/ }).click();
    await expect(A.page.getByRole('button', { name: 'Espoir (1)' })).toBeVisible();

    // votes from both sides are tallied identically
    for (const p of [A, B]) {
      await p.page.goto(p.page.url().replace(/#.*/, '#/votes'));
      await p.page.getByRole('button', { name: 'Voter : CRISPR-Cas9, des ciseaux génétiques' }).click();
    }
    for (const p of [A, B]) await expect(p.page.getByTestId('votes-total')).toHaveText('2 votes au total');

    // guided tour: A guides, B follows and receives navigation + quiz
    await A.page.goto(A.page.url().replace(/#.*/, '#/visites'));
    await A.page.getByRole('button', { name: 'Lancer une visite' }).click();
    await B.page.goto(B.page.url().replace(/#.*/, '#/visites'));
    await B.page.getByRole('button', { name: 'Suivre cette visite' }).click();
    await expect(A.page.getByTestId('participants')).toContainText('Bao');
    await A.page.getByLabel('Montrer une salle').selectOption('espace');
    await A.page.getByRole('button', { name: 'Montrer une salle' }).click();
    await expect(B.page).toHaveURL(/#\/salles\/espace/);
    await A.page.goto(A.page.url().replace(/#.*/, '#/visites'));
    await A.page.getByLabel('Montrer une découverte').selectOption('jwst');
    await A.page.getByRole('button', { name: 'Lancer un quiz sur cette découverte' }).click();
    await expect(B.page).toHaveURL(/#\/decouvertes\/jwst/);
    await B.page.getByRole('button', { name: '2021', exact: true }).click();
    await expect(B.page.getByRole('status').filter({ hasText: 'Bonne réponse' })).toBeVisible();
    await A.page.goto(A.page.url().replace(/#.*/, '#/visites'));
    await expect(A.page.getByText('1 réponse', { exact: true })).toBeVisible();
    await B.page.screenshot({ path: 'test-results/evidence-tour-B.png' });
    await A.page.getByRole('button', { name: 'Terminer la visite' }).click();
    await expect(B.page.getByTestId('tour-step')).toContainText('terminée');
    await A.context.close();
    await B.context.close();
  });
});

test.describe('Resilience', () => {
  test('signaling outage after connection: existing peers keep syncing directly', async ({ browser, room }) => {
    // Every signaling WebSocket goes through this proxy so the test can "unplug" the relay mid-session.
    let signalingUp = true;
    const sockets: Array<{ close: () => Promise<void> }> = [];
    const proxied = async () => {
      const context = await browser.newContext();
      await context.routeWebSocket(/127\.0\.0\.1:8787/, (ws) => {
        if (!signalingUp) return void ws.close();
        ws.connectToServer();
        sockets.push(ws);
      });
      return context;
    };
    const A = await openPeer(await proxied(), room, 'A');
    const B = await openPeer(await proxied(), room, 'B');
    await waitForPeers(A, 1);
    const id = await createExhibition(A, 'Avant la coupure');
    await expect.poll(() => B.page.evaluate(() => window.__fm.exhibitions().length)).toBe(1);

    signalingUp = false;
    await Promise.all(sockets.map((s) => s.close()));
    await A.page.waitForTimeout(3_000); // let both apps notice the relay is gone

    await A.page.getByLabel('Titre', { exact: true }).fill('Pendant la coupure');
    await A.page.getByLabel('Titre', { exact: true }).blur();
    await expect.poll(() => B.page.evaluate((i) => window.__fm.exhibitions().find((e) => e.id === i)?.title, id)).toBe('Pendant la coupure');
    expect(await A.page.evaluate(() => window.__fm.peers().length)).toBe(1);
    expect(await B.page.evaluate(() => window.__fm.status())).toBe('online');
    await A.context.close();
    await B.context.close();
  });

  test('three browsers converge (full mesh)', async ({ browser, room }) => {
    const peers = await Promise.all(['A', 'B', 'C'].map(async (n) => openPeer(await browser.newContext(), room, n)));
    for (const p of peers) await waitForPeers(p, 2);
    const id = await createExhibition(peers[0]!, 'Trois visiteurs');
    await Promise.all(peers.map((p) => p.page.goto(p.page.url().replace(/#.*/, `#/expositions/${id}`))));
    await Promise.all(peers.map((p, i) =>
      p.page.getByLabel('Choisir une découverte', { exact: true }).selectOption(['jwst', 'dart', 'curiosity'][i]!)
        .then(() => p.page.getByRole('button', { name: 'Ajouter' }).first().click())));
    await expect.poll(async () => {
      const docs = await Promise.all(peers.map((p) => p.page.evaluate(() => window.__fm.docCanonical())));
      return new Set(docs).size === 1 && docs[0]!.includes('curiosity');
    }, { timeout: 20_000, message: 'three documents converge' }).toBe(true);
    for (const p of peers) await p.context.close();
  });
});

test.describe('Collections over P2P', () => {
  test('a community copy of a collection is shared, co-edited and reacted to by two browsers', async ({ browser, room }) => {
    const A = await openPeer(await browser.newContext(), room, 'A');
    const B = await openPeer(await browser.newContext(), room, 'B');
    await setPseudonym(A.page, 'Ada');
    await setPseudonym(B.page, 'Bao');
    await waitForPeers(A, 1);

    await A.page.goto(A.page.url().replace(/#.*/, '#/collections/revolution-ia'));
    await A.page.getByRole('button', { name: 'Créer une copie collaborative' }).click();
    const id = A.page.url().split('/expositions/')[1]!;

    // B opens the same exhibition through the invite path and sees all 11 pieces
    await B.page.goto(B.page.url().replace(/#.*/, `#/expositions/${id}`));
    await expect(B.page.getByTestId('exhibit-item')).toHaveCount(11);
    await expect(B.page.getByRole('link', { name: /Copie collaborative de la collection : La révolution de l’IA/ })).toBeVisible();

    await B.page.getByLabel('Titre', { exact: true }).fill('IA : notre lecture');
    await B.page.getByLabel('Titre', { exact: true }).blur();
    await B.page.getByTestId('exhibition-reactions').getByRole('button', { name: /^Inspirant/ }).click();
    await B.page.getByRole('button', { name: 'Voter : L’architecture Transformer' }).click();

    await expect(A.page.getByLabel('Titre', { exact: true })).toHaveValue('IA : notre lecture');
    await expect(A.page.getByTestId('exhibition-reactions').getByRole('button', { name: 'Inspirant (1)' })).toBeVisible();
    await expect(A.page.getByTestId('exhibition-log')).toContainText('Bao');
    await expect(A.page.getByRole('button', { name: 'Voter : L’architecture Transformer' }).locator('xpath=..')).toContainText('1 vote');
    await A.page.screenshot({ path: 'test-results/evidence-collection-copy-A.png', fullPage: true });
    await A.context.close();
    await B.context.close();
  });
});

test.describe('Visitor images over P2P', () => {
  test('a cover image compressed in browser A reaches browser B through the shared document', async ({ browser, room }) => {
    const sharp = (await import('sharp')).default;
    const png = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#e9b44c' } }).png().toBuffer();
    const A = await openPeer(await browser.newContext(), room, 'A');
    const B = await openPeer(await browser.newContext(), room, 'B');
    await waitForPeers(A, 1);
    const id = await createExhibition(A, 'Galerie partagée');

    await A.page.getByLabel('Image de couverture (facultatif)').setInputFiles({ name: 'salle.png', mimeType: 'image/png', buffer: png });
    await A.page.locator('#cover-alt').fill('Une salle dorée');
    await A.page.getByRole('button', { name: 'Définir comme couverture' }).click();
    const coverA = await A.page.getByTestId('exhibition-cover').getAttribute('src');
    expect(coverA).toMatch(/^data:image\/(webp|jpeg);base64,/);
    expect(coverA!.length).toBeLessThanOrEqual(110_000);

    await B.page.goto(B.page.url().replace(/#.*/, `#/expositions/${id}`));
    await expect(B.page.getByTestId('exhibition-cover')).toHaveAttribute('src', coverA!);
    await expect(B.page.getByRole('img', { name: 'Une salle dorée' }).first()).toBeVisible();
    await expect(B.page.getByTestId('exhibition-log')).toContainText('a changé la couverture');
    await A.context.close();
    await B.context.close();
  });
});
