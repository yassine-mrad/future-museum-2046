// UNIT/INTEGRATION tests over an in-memory loopback network.
// They prove the sync and validation LOGIC. They are not proof of WebRTC P2P (see tests/e2e/p2p.spec.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { ExhibitionRepository } from '../domain/exhibitions';
import { RecordStore, VotingRepository, CapsuleRepository } from '../domain/records';
import { createGuardedTransport } from '../p2p/guarded-transport';
import { LoopbackNetwork } from '../p2p/loopback';
import type { CollaborationTransport } from '../p2p/types';
import { openDatabase, type MuseumDB } from '../storage/db';
import { CollaborationSyncService } from './collaboration-sync';

let n = 0;
const dbs: MuseumDB[] = [];

async function node(net: LoopbackNetwork, id: string) {
  const db = openDatabase(`test-${Date.now()}-${n++}`);
  dbs.push(db);
  const doc = new Y.Doc();
  const records = new RecordStore(db);
  await records.load();
  const sync = new CollaborationSyncService(doc, records, db);
  const transport: CollaborationTransport = createGuardedTransport(net.join(id));
  const detach = sync.attach(transport);
  return {
    id, doc, records, sync, transport, detach,
    exhibitions: new ExhibitionRepository(doc),
    voting: new VotingRepository(records),
    capsules: new CapsuleRepository(records),
  };
}

const alice = { key: crypto.randomUUID(), name: 'Alice' };
const bob = { key: crypto.randomUUID(), name: 'Bob' };
const settle = () => new Promise((r) => setTimeout(r, 120));

afterEach(async () => {
  for (const db of dbs.splice(0)) { db.close(); await db.delete(); }
});

describe('CollaborationSyncService (loopback)', () => {
  it('delivers a new exhibition and an edit in both directions', async () => {
    const net = new LoopbackNetwork();
    const a = await node(net, 'A');
    const b = await node(net, 'B');
    const id = a.exhibitions.create({ title: 'Océans 2046', description: 'Départ', theme: 'planete' }, alice);
    await settle();
    expect(b.exhibitions.get(id)?.title).toBe('Océans 2046');
    b.exhibitions.editText(id, 'title', 'Océans vivants 2046', bob);
    await settle();
    expect(a.exhibitions.get(id)?.title).toBe('Océans vivants 2046');
    expect(a.exhibitions.get(id)?.contributors.map((c) => c.name).sort()).toEqual(['Alice', 'Bob']);
  });

  it('converges after concurrent edits made while disconnected', async () => {
    const net = new LoopbackNetwork();
    const a = await node(net, 'A');
    const b = await node(net, 'B');
    const id = a.exhibitions.create({ title: 'Titre', description: 'début fin', theme: 'ia' }, alice);
    await settle();
    // B goes offline; both edit different parts of the same text and the same title.
    b.detach();
    await b.transport.leave();
    a.exhibitions.editText(id, 'description', 'début ALICE fin', alice);
    b.exhibitions.editText(id, 'description', 'début fin BOB', bob);
    a.exhibitions.editText(id, 'title', 'Titre A', alice);
    b.exhibitions.addItem(id, { kind: 'curated', discoveryId: 'alphafold' }, bob);
    // B reconnects: the state-vector handshake sends only what is missing.
    const b2 = createGuardedTransport(net.join('B2'));
    b.sync.attach(b2);
    await settle();
    const ea = a.exhibitions.get(id)!;
    const eb = b.exhibitions.get(id)!;
    expect(ea).toEqual(eb);
    expect(ea.description).toContain('ALICE');
    expect(ea.description).toContain('BOB');
    expect(ea.items).toHaveLength(1);
    // Y.Doc.toJSON only lists root types accessed locally, so compare each root explicitly.
    for (const root of ['exhibitions', 'meta']) expect(a.doc.getMap(root).toJSON()).toEqual(b.doc.getMap(root).toJSON());
  });

  it('syncs votes as a set: duplicates collapse, concurrent votes all count', async () => {
    const net = new LoopbackNetwork();
    const a = await node(net, 'A');
    const b = await node(net, 'B');
    await a.voting.vote('crispr-cas9', alice.key);
    await a.voting.vote('crispr-cas9', alice.key); // second vote from same identity: no-op
    await b.voting.vote('crispr-cas9', bob.key);
    await settle();
    for (const x of [a, b]) {
      const votes = x.records.snapshot.get().votes;
      expect(votes).toHaveLength(2);
      expect(VotingRepository.tally(votes).get('crispr-cas9')).toBe(2);
    }
  });

  it('syncs a community copy of a collection and reactions on it', async () => {
    const net = new LoopbackNetwork();
    const a = await node(net, 'A');
    const b = await node(net, 'B');
    const id = a.exhibitions.create({ title: 'Copie', description: '', theme: 'ia', basedOn: 'collection-revolution-ia', discoveryIds: ['alexnet', 'transformer'] }, alice);
    await settle();
    expect(b.exhibitions.get(id)?.basedOn).toBe('collection-revolution-ia');
    expect(b.exhibitions.get(id)?.items).toHaveLength(2);
    await b.capsules.react(id, 'inspirant', bob.key);
    await settle();
    expect(a.records.snapshot.get().reactions.map((r) => r.capsuleId)).toEqual([id]);
  });

  it('exchanges records created before peers met (late joiner)', async () => {
    const net = new LoopbackNetwork();
    const a = await node(net, 'A');
    await a.capsules.create('J’espère que plus personne ne souffrira de la faim en 2046.', 'faim', alice);
    const b = await node(net, 'B');
    await settle();
    expect(b.records.snapshot.get().capsules).toHaveLength(1);
    expect(b.sync.status.get().syncedPeers).toContain('A');
  });

  it('rejects malformed, oversized and unknown-schema messages without crashing', async () => {
    const net = new LoopbackNetwork();
    const a = await node(net, 'A');
    const b = await node(net, 'B');
    const id = a.exhibitions.create({ title: 'Stable', description: '', theme: 'culture' }, alice);
    await settle();
    const before = JSON.stringify(b.doc.toJSON());
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    a.transport.sendUnchecked('doc-up', new Uint8Array([255, 255, 255, 1, 2]));
    a.transport.sendUnchecked('doc-up', new Uint8Array(300 * 1024).fill(1));
    a.transport.sendUnchecked('rec', { v: 1, t: 'push', records: [{ kind: 'vote', id: 'x', discoveryId: 'nope' }] });
    a.transport.sendUnchecked('rec', { v: 99, t: 'hack' });
    a.transport.sendUnchecked('presence', '<img src=x onerror=alert(1)>');
    await settle();
    warn.mockRestore();
    expect(JSON.stringify(b.doc.toJSON())).toBe(before);
    expect(b.records.snapshot.get().votes).toHaveLength(0);
    const stats = b.transport.stats();
    expect(stats['doc-up']!.rejected).toBe(2);
    expect(stats.rec!.rejected).toBe(1);
    expect(b.records.rejected.get()).toBe(1);
    // valid traffic still flows afterwards
    a.exhibitions.editText(id, 'title', 'Toujours stable', alice);
    await settle();
    expect(b.exhibitions.get(id)?.title).toBe('Toujours stable');
  });

  it('a late joiner receives an image-rich museum larger than 2 MiB in the handshake', async () => {
    const net = new LoopbackNetwork();
    const a = await node(net, 'A');
    const image = `data:image/webp;base64,${'A'.repeat(100_000)}`;
    for (let i = 0; i < 25; i++) {
      const id = a.exhibitions.create({ title: `Galerie ${i}`, description: '', theme: 'culture' }, alice);
      a.exhibitions.setCover(id, { image, alt: 'couverture' }, alice);
    }
    expect(Y.encodeStateAsUpdate(a.doc).byteLength).toBeGreaterThan(2 * 1024 * 1024);
    const b = await node(net, 'B');
    await vi.waitFor(() => expect(b.exhibitions.list()).toHaveLength(25), { timeout: 5000 });
    expect(b.exhibitions.list().every((e) => e.cover === image)).toBe(true);
  });

  it('drops invalid exhibition data written into the shared document by a hostile peer', async () => {
    const doc = new Y.Doc();
    const repo = new ExhibitionRepository(doc);
    const evil = new Y.Map<unknown>();
    doc.getMap('exhibitions').set('not-a-uuid', evil);
    evil.set('id', 'not-a-uuid');
    evil.set('title', 'x'.repeat(10_000));
    expect(repo.list()).toEqual([]);
    expect(repo.invalidCount.get()).toBe(1);
  });
});
