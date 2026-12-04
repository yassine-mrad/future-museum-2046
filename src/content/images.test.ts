/// <reference types="node" />
import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { ExhibitionRepository } from '../domain/exhibitions';
import { MAX_IMAGES_PER_EXHIBITION } from '../domain/schemas';
import { COLLECTIONS } from './collections';
import { DISCOVERIES } from './discoveries';
import { collectionCover, collectionGallery, discoveryImage, type MuseumImage } from './images';

const files = (img: MuseumImage) => img.srcSet.split(', ').map((s) => `public/${s.split(' ')[0]}`);

describe('museum images', () => {
  const all = [
    ...DISCOVERIES.map(discoveryImage),
    ...COLLECTIONS.map(collectionCover),
    ...COLLECTIONS.flatMap(collectionGallery),
  ];

  it('every discovery and collection has local WebP files at both widths, small enough for mobile', () => {
    expect(all).toHaveLength(DISCOVERIES.length + COLLECTIONS.length * 4);
    for (const img of all) {
      for (const file of files(img)) {
        expect(existsSync(file), file).toBe(true);
        expect(file).toMatch(/\.webp$/);
        expect(statSync(file).size, file).toBeLessThan(120_000);
      }
      expect(img.full).toBe(files(img)[1]!.replace(/^public\//, ''));
    }
  });

  it('carries alt text, credit and licence metadata, and no remote URL', () => {
    for (const img of all) {
      expect(img.alt.length).toBeGreaterThan(10);
      expect(img.credit).toMatch(/originale/);
      expect(img.license).toMatch(/CC BY 4\.0/);
      expect(img.src).not.toMatch(/^https?:/);
    }
  });
});

describe('visitor images in community exhibitions', () => {
  const ada = { key: crypto.randomUUID(), name: 'Ada' };
  const png = 'data:image/png;base64,iVBORw0KGgo=';

  it('sets, validates and clears a cover', () => {
    const repo = new ExhibitionRepository(new Y.Doc());
    const id = repo.create({ title: 'Avec couverture', description: '', theme: 'culture' }, ada);
    expect(() => repo.setCover(id, { image: 'https://tracker.example/x.png', alt: 'x' }, ada)).toThrow();
    expect(() => repo.setCover(id, { image: 'data:image/svg+xml;base64,PHN2Zz4=', alt: 'x' }, ada)).toThrow();
    expect(() => repo.setCover(id, { image: png, alt: '  ' }, ada)).toThrow(/Décrivez/);
    repo.setCover(id, { image: png, alt: 'Une salle de musée' }, ada);
    expect(repo.get(id)).toMatchObject({ cover: png, coverAlt: 'Une salle de musée' });
    expect(repo.get(id)!.log.at(-1)!.action).toBe('cover');
    repo.setCover(id, undefined, ada);
    expect(repo.get(id)!.cover).toBeUndefined();
  });

  it(`limits an exhibition to ${MAX_IMAGES_PER_EXHIBITION} images`, () => {
    const repo = new ExhibitionRepository(new Y.Doc());
    const id = repo.create({ title: 'Galerie', description: '', theme: 'culture' }, ada);
    repo.setCover(id, { image: png, alt: 'couverture' }, ada);
    const piece = { kind: 'custom' as const, title: 'Pièce', year: 2030, era: 'futur' as const, text: '', image: png, imageAlt: 'image' };
    for (let i = 1; i < MAX_IMAGES_PER_EXHIBITION; i++) repo.addItem(id, piece, ada);
    expect(() => repo.addItem(id, piece, ada)).toThrow(/au plus/);
    repo.addItem(id, { ...piece, image: undefined, imageAlt: undefined }, ada); // text-only pieces still allowed
    repo.setCover(id, { image: png, alt: 'nouvelle couverture' }, ada); // replacing the cover doesn't add an image
  });
});
