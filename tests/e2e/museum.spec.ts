/** Single-visitor browser tests: UI flows, persistence, responsive layout, offline mode. */
import { expect, openPeer, test } from './fixtures';

test.describe('Museum (one visitor)', () => {
  test('homepage tells the story and separates documented from imagined', async ({ browser, room }) => {
    const { page, context } = await openPeer(await browser.newContext(), room, 'solo', false);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('2046');
    await expect(page.getByText('Tout ce qui précède 2026 est documenté et sourcé.')).toBeVisible();
    await expect(page.getByRole('toolbar', { name: 'La frise 2006–2046' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Le plan du musée' })).toBeVisible();
    await expect(page.locator('ol li a[href^="#/salles/"]')).toHaveCount(6);
    await expect(page.getByRole('heading', { name: 'Rejoindre le musée vivant ?' })).toBeVisible();
    await page.screenshot({ path: 'test-results/screen-home.png', fullPage: true });
    await context.close();
  });

  test('rooms, timeline filters and discovery details', async ({ browser, room }) => {
    const { page, context } = await openPeer(await browser.newContext(), room, 'solo', false);
    await page.getByRole('link', { name: /Espace et exploration/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Espace et exploration' })).toBeVisible();
    await page.getByRole('link', { name: 'DART dévie un astéroïde' }).click();
    await expect(page.getByText('Réalisation documentée (2006–2026)')).toBeVisible();
    await expect(page.getByRole('link', { name: 'NASA — Mission DART' })).toHaveAttribute('href', /^https:/);

    // an imagined discovery is explicitly labelled as fiction
    await page.goto(page.url().replace(/#.*/, '#/decouvertes/premiers-pas-mars'));
    await expect(page.getByRole('note')).toContainText('fiction');

    // timeline: filter imagined only, then by room, keyboard navigation between years
    await page.goto(page.url().replace(/#.*/, '#/frise'));
    await page.getByRole('button', { name: 'Scénario imaginé', exact: true }).click();
    const toolbar = page.getByRole('toolbar', { name: 'La frise 2006–2046' });
    await expect(toolbar.getByRole('button', { name: /^2015,/ })).toHaveCount(0);
    await page.getByLabel('Salle').selectOption('medecine');
    await expect(toolbar.getByRole('button')).toHaveCount(3);
    await toolbar.getByRole('button').first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(toolbar.getByRole('button', { pressed: true })).toHaveAccessibleName(/^2037,/);
    await context.close();
  });

  test('create an exhibition, add pieces, persist across reload', async ({ browser, room }) => {
    const { page, context } = await openPeer(await browser.newContext(), room, 'solo', false);
    await page.goto(page.url().replace(/#.*/, '#/expositions'));
    await expect(page.getByText('Aucune exposition pour l’instant')).toBeVisible();
    await page.getByLabel('Titre', { exact: true }).fill('Les océans de 2046');
    await page.getByLabel('Présentation').fill('Ce que nous avons sauvé.');
    await page.getByRole('button', { name: 'Créer une exposition' }).click();
    await page.getByLabel('Choisir une découverte', { exact: true }).selectOption('traite-haute-mer');
    await page.getByRole('button', { name: 'Ajouter' }).first().click();
    await page.getByLabel('Titre de la découverte').fill('Récifs de ma ville');
    await page.getByLabel('Année', { exact: true }).fill('2041');
    await page.getByLabel('Description', { exact: true }).fill('Une idée de visiteur.');
    await page.getByLabel(/Lien vers une source/).fill('javascript:alert(1)');
    await page.getByRole('button', { name: 'Ajouter' }).nth(1).click();
    await expect(page.getByRole('alert')).toContainText('https://');
    await page.getByLabel(/Lien vers une source/).fill('https://example.org/recifs');
    await page.getByRole('button', { name: 'Ajouter' }).nth(1).click();
    await expect(page.getByTestId('exhibit-item')).toHaveCount(2);
    await expect(page.getByTestId('exhibit-item').nth(1).getByText('Scénario imaginé')).toBeVisible();
    await page.evaluate(() => window.__fm.flush());
    await page.reload();
    await expect(page.getByTestId('exhibit-item')).toHaveCount(2);
    await expect(page.getByTestId('exhibition-log')).toContainText('a ajouté une pièce');
    await context.close();
  });

  test('capsules and votes work offline-first for a single visitor', async ({ browser, room }) => {
    const { page, context } = await openPeer(await browser.newContext(), room, 'solo', false);
    await page.goto(page.url().replace(/#.*/, '#/capsules'));
    await expect(page.getByText('Aucun serveur ne garde ces messages')).toBeVisible();
    await page.getByRole('button', { name: 'J’espère que l’humanité protège chaque océan.' }).click();
    await page.getByLabel('Thème', { exact: true }).selectOption('oceans');
    await page.getByRole('button', { name: 'Déposer le message' }).click();
    await expect(page.getByTestId('capsule-list')).toContainText('protège chaque océan');
    await page.getByLabel('Filtrer par thème').selectOption('faim');
    await expect(page.getByText('La capsule est vide')).toBeVisible();

    await page.goto(page.url().replace(/#.*/, '#/votes'));
    await expect(page.getByText('pas un consensus scientifique')).toBeVisible();
    const btn = page.getByRole('button', { name: 'Voter : Les ondes gravitationnelles détectées' });
    await btn.click();
    await expect(page.getByRole('button', { name: 'Voté : Les ondes gravitationnelles détectées' })).toBeDisabled();
    await expect(page.getByTestId('votes-total')).toHaveText('1 vote au total');
    await context.close();
  });

  test('responsive: mobile menu and no horizontal page overflow', async ({ browser, room }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    const { page } = await openPeer(context, room, 'mobile', false);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.locator('#mobile-nav').getByRole('link', { name: 'Messages à 2046' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Messages à l’humanité de 2046' })).toBeVisible();
    await expect(page.locator('#mobile-nav')).toHaveCount(0);
    for (const path of ['/', '/frise', '/salles/ia', '/collections', '/collections/au-dela-de-la-terre', '/expositions', '/votes', '/reseau']) {
      await page.goto(page.url().replace(/#.*/, `#${path}`));
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
    }
    await page.goto(page.url().replace(/#.*/, '#/'));
    await page.screenshot({ path: 'test-results/screen-home-mobile.png', fullPage: true });
    // smallest desktop layout: the full navigation and the live badge must fit
    await page.setViewportSize({ width: 1024, height: 768 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    const badge = await page.getByTestId('live-badge').boundingBox();
    expect(badge!.x + badge!.width).toBeLessThanOrEqual(1024);
    await context.close();
  });

  test('offline: the app shell and local data load without network', async ({ browser, room }) => {
    const context = await browser.newContext();
    const { page } = await openPeer(context, room, 'offline', false);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { message: 'service worker controls the page' }).toBe(true);
    await page.goto(page.url().replace(/#.*/, '#/capsules'));
    await page.getByLabel('Votre message').fill('Écrit avant de perdre le réseau.');
    await page.getByRole('button', { name: 'Déposer le message' }).click();
    await expect(page.getByTestId('capsule-list')).toContainText('Écrit avant de perdre le réseau.'); // write committed

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Messages à l’humanité de 2046' })).toBeVisible();
    await expect(page.getByText('Vous êtes hors ligne.')).toBeVisible();
    await expect(page.getByTestId('capsule-list')).toContainText('Écrit avant de perdre le réseau.');
    // local contributions keep working offline
    await page.getByLabel('Votre message').fill('Écrit hors ligne, partagé plus tard.');
    await page.getByRole('button', { name: 'Déposer le message' }).click();
    await expect(page.getByTestId('capsule-list')).toContainText('Écrit hors ligne');
    await page.goto(page.url().replace(/#.*/, '#/salles/culture'));
    await expect(page.getByRole('heading', { level: 1, name: 'Culture et créativité' })).toBeVisible();
    await context.setOffline(false);
    await context.close();
  });

  test('export then import a backup merges without duplicates', async ({ browser, room }) => {
    const { page, context } = await openPeer(await browser.newContext(), room, 'backup', false);
    await page.goto(page.url().replace(/#.*/, '#/capsules'));
    await page.getByLabel('Votre message').fill('À sauvegarder précieusement.');
    await page.getByRole('button', { name: 'Déposer le message' }).click();
    await page.goto(page.url().replace(/#.*/, '#/donnees'));
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter mes données' }).click()]);
    const file = await download.path();
    await page.locator('input[type=file]').setInputFiles(file);
    await expect(page.getByText('Sauvegarde fusionnée : 0 élément ajouté')).toBeVisible();
    expect(await page.evaluate(() => window.__fm.records().capsules.length)).toBe(1);
    await page.locator('input[type=file]').setInputFiles({ name: 'faux.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"autre"}') });
    await expect(page.getByRole('alert')).toContainText('pas une sauvegarde');
    await context.close();
  });
});

test.describe('Curated collections', () => {
  test('browse, filter, read sources, filter the timeline and create a community copy', async ({ browser, room }) => {
    const { page, context } = await openPeer(await browser.newContext(), room, 'solo', false);
    await page.goto(page.url().replace(/#.*/, '#/collections'));
    await expect(page.getByTestId('collection-list').getByRole('listitem')).toHaveCount(6);
    await page.getByRole('button', { name: 'Médecine et humanité', exact: true }).click();
    await expect(page.getByTestId('collection-list').getByRole('listitem')).toHaveCount(1);
    await page.getByRole('link', { name: 'L’avenir de la médecine' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'L’avenir de la médecine' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'MHRA — Communiqué du 16 novembre 2023' })).toHaveAttribute('href', /^https:\/\/www\.gov\.uk\//);
    await expect(page.getByText('Scénario imaginé').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Questions pour en discuter' })).toBeVisible();
    await page.screenshot({ path: 'test-results/screen-collection.png', fullPage: true });

    // timeline filtered on this collection
    await page.getByRole('link', { name: 'Voir sur la frise' }).click();
    await expect(page.getByLabel('Collection', { exact: true })).toHaveValue('avenir-medecine');
    await expect(page.getByText('12 découvertes')).toBeVisible();

    // community copy: separate, editable, carries every piece
    await page.goto(page.url().replace(/#.*/, '#/collections/avenir-medecine'));
    await page.getByRole('button', { name: 'Créer une copie collaborative' }).click();
    await expect(page.getByLabel('Titre', { exact: true })).toHaveValue('L’avenir de la médecine, version des visiteurs');
    await expect(page.getByTestId('exhibit-item')).toHaveCount(12);
    await page.getByLabel('Titre', { exact: true }).fill('Notre médecine de demain');
    await page.getByLabel('Titre', { exact: true }).blur();
    await page.getByRole('link', { name: /Copie collaborative de la collection/ }).click();
    await expect(page.getByTestId('collection-copies')).toContainText('Notre médecine de demain');
    await expect(page.getByRole('heading', { level: 1, name: 'L’avenir de la médecine' })).toBeVisible(); // curated title unchanged
    await context.close();
  });
});

test.describe('Museum imagery', () => {
  test('covers and discovery images load; the gallery opens fullscreen and works with the keyboard', async ({ browser, room }) => {
    const { page, context } = await openPeer(await browser.newContext(), room, 'solo', false);
    await page.goto(page.url().replace(/#.*/, '#/collections/au-dela-de-la-terre'));
    const cover = page.locator('header img').first();
    await expect(cover).toHaveAttribute('src', /images\/covers\/au-dela-de-la-terre-800\.webp/);
    await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

    const gallery = page.getByTestId('gallery');
    await gallery.scrollIntoViewIfNeeded();
    const first = gallery.getByRole('button').first();
    await first.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('1 sur 15')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByText('2 sur 15')).toBeVisible();
    await expect(dialog.locator('img')).toHaveAttribute('src', /-1200\.webp$/);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(first).toBeFocused();

    await page.goto(page.url().replace(/#.*/, '#/decouvertes/jwst'));
    const hero = page.locator('figure img').first();
    await expect.poll(() => hero.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('figure figcaption').first()).toContainText('Illustration originale générée pour Future Museum 2046');
    await context.close();
  });

  test('a missing image shows an accessible placeholder instead of a broken picture', async ({ browser, room }) => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.route(/\/images\/discoveries\//, (r) => r.abort());
    const { page } = await openPeer(context, room, 'no-images', false);
    await page.goto(page.url().replace(/#.*/, '#/decouvertes/curiosity'));
    await expect(page.getByRole('img', { name: 'Illustration évoquant « Curiosity se pose sur Mars »' })).toContainText('Image indisponible');
    await context.close();
  });
});
