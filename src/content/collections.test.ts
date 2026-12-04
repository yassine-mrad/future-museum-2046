import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { ExhibitionRepository } from '../domain/exhibitions';
import { COLLECTIONS, CollectionSchema, collectionDiscoveries, relatedCollections } from './collections';
import { discoveryById } from './discoveries';

const ada = { key: crypto.randomUUID(), name: 'Ada' };

describe('curated collections', () => {
  it('has at least six valid collections with unique ids and slugs', () => {
    expect(COLLECTIONS.length).toBeGreaterThanOrEqual(6);
    for (const c of COLLECTIONS) expect(CollectionSchema.safeParse(c).error?.issues ?? []).toEqual([]);
    expect(new Set(COLLECTIONS.map((c) => c.id)).size).toBe(COLLECTIONS.length);
    expect(new Set(COLLECTIONS.map((c) => c.slug)).size).toBe(COLLECTIONS.length);
  });

  it('each collection has ≥ 10 distinct discoveries mixing documented and imagined ones', () => {
    for (const c of COLLECTIONS) {
      expect(new Set(c.discoveries).size, c.id).toBe(c.discoveries.length);
      expect(c.discoveries.length, c.id).toBeGreaterThanOrEqual(10);
      const ds = c.discoveries.map((id) => discoveryById(id)!);
      expect(ds.some((d) => d.era === 'reel'), c.id).toBe(true);
      expect(ds.some((d) => d.era === 'futur'), c.id).toBe(true);
      for (const d of ds.filter((x) => x.era === 'reel')) expect(d.source?.url, d.id).toMatch(/^https:\/\//);
    }
  });

  it('reads chronologically and links to other collections, never to itself', () => {
    for (const c of COLLECTIONS) {
      const years = collectionDiscoveries(c).map((d) => d.year);
      expect(years).toEqual([...years].sort((a, b) => a - b));
      const related = relatedCollections(c);
      expect(related.length).toBeGreaterThan(0);
      expect(related.some((r) => r.id === c.id)).toBe(false);
    }
  });
});

describe('community copy of a collection', () => {
  const c = COLLECTIONS[0]!;
  const seed = () => collectionDiscoveries(c).map((d) => d.id);

  it('creates an editable, separate exhibition with every piece, in one update', () => {
    const doc = new Y.Doc();
    const repo = new ExhibitionRepository(doc);
    let updates = 0;
    doc.on('update', () => updates++);
    const id = repo.create({ title: `${c.title}, version des visiteurs`, description: c.description.join('\n\n'), theme: c.theme, basedOn: c.id, discoveryIds: seed() }, ada);
    expect(updates).toBe(1);
    const ex = repo.get(id)!;
    expect(ex.basedOn).toBe(c.id);
    expect(ex.items.map((i) => (i.kind === 'curated' ? i.discoveryId : ''))).toEqual(seed());
    expect(ex.log.map((l) => l.action)).toEqual(['create']);

    repo.removeItem(id, ex.items[0]!.id, ada);
    repo.editText(id, 'title', 'Ma version', ada);
    expect(repo.get(id)!.items).toHaveLength(seed().length - 1);
    expect(c.discoveries).toHaveLength(seed().length); // the curated collection is untouched
  });

  it('rejects an unknown discovery without writing anything', () => {
    const doc = new Y.Doc();
    const repo = new ExhibitionRepository(doc);
    expect(() => repo.create({ title: 'X', description: '', theme: 'ia', basedOn: c.id, discoveryIds: ['inexistante'] }, ada)).toThrow();
    expect(repo.list()).toEqual([]);
  });

  it('peers without the basedOn field still read the exhibition', () => {
    const doc = new Y.Doc();
    const repo = new ExhibitionRepository(doc);
    const id = repo.create({ title: 'Sans source', description: '', theme: 'cites' }, ada);
    expect(repo.get(id)?.basedOn).toBeUndefined();
  });
});
