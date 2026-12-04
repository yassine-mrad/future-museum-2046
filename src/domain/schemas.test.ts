import { describe, expect, it } from 'vitest';
import { CapsuleSchema, ExhibitItemSchema, PresenceSchema, TourMessageSchema, VoteSchema, voteId } from './schemas';
import { pickWinner } from './records';
import { DISCOVERIES } from '../content/discoveries';

const key = '7d4a5f1e-2b3c-4d5e-8f90-123456789abc';
const now = Date.now();

describe('peer-data schemas', () => {
  it('accepts a well-formed vote and rejects forged ids, unknown discoveries and future dates', () => {
    const ok = { kind: 'vote', v: 1, id: voteId('crispr-cas9', key), discoveryId: 'crispr-cas9', voterKey: key, createdAt: now };
    expect(VoteSchema.safeParse(ok).success).toBe(true);
    expect(VoteSchema.safeParse({ ...ok, id: 'crispr-cas9:someone-else' }).success).toBe(false);
    expect(VoteSchema.safeParse({ ...ok, discoveryId: 'inexistant', id: voteId('inexistant', key) }).success).toBe(false);
    expect(VoteSchema.safeParse({ ...ok, createdAt: now + 10 * 24 * 3600_000 }).success).toBe(false);
    expect(VoteSchema.safeParse({ ...ok, v: 2 }).success).toBe(false);
  });

  it('bounds capsule messages and author names', () => {
    const c = { kind: 'capsule', v: 1, id: crypto.randomUUID(), message: 'Bonjour 2046', theme: 'lien', author: { key, name: 'Ada' }, createdAt: now };
    expect(CapsuleSchema.safeParse(c).success).toBe(true);
    expect(CapsuleSchema.safeParse({ ...c, message: 'x'.repeat(281) }).success).toBe(false);
    expect(CapsuleSchema.safeParse({ ...c, author: { key, name: '' } }).success).toBe(false);
    expect(CapsuleSchema.safeParse({ ...c, theme: 'politique' }).success).toBe(false);
  });

  it('only accepts https references and small re-encoded data-URL images', () => {
    const base = { kind: 'custom', id: crypto.randomUUID(), title: 'Idée', year: 2040, era: 'futur', text: '', addedBy: { key, name: 'Ada' }, addedAt: now };
    expect(ExhibitItemSchema.safeParse({ ...base, reference: 'https://example.org/a' }).success).toBe(true);
    for (const reference of ['javascript:alert(1)', 'http://example.org', 'data:text/html,<script>']) {
      expect(ExhibitItemSchema.safeParse({ ...base, reference }).success).toBe(false);
    }
    expect(ExhibitItemSchema.safeParse({ ...base, image: 'data:image/webp;base64,AAAA' }).success).toBe(true);
    expect(ExhibitItemSchema.safeParse({ ...base, image: 'data:image/svg+xml;base64,PHN2Zz4=' }).success).toBe(false);
    expect(ExhibitItemSchema.safeParse({ ...base, image: 'https://tracker.example/pixel.png' }).success).toBe(false);
  });

  it('rejects presence and tour messages with missing or unknown fields', () => {
    expect(PresenceSchema.safeParse({ v: 1, name: 'x' }).success).toBe(false);
    expect(TourMessageSchema.safeParse({ v: 1, t: 'hijack', tourId: key }).success).toBe(false);
    expect(TourMessageSchema.safeParse({ v: 1, t: 'step', tourId: key, step: { kind: 'discovery', discoveryId: 'nope' }, seq: 1 }).success).toBe(false);
  });

  it('resolves same-id conflicts deterministically, whatever the order', () => {
    const a = { kind: 'vote', v: 1, id: voteId('jwst', key), discoveryId: 'jwst', voterKey: key, createdAt: now } as const;
    const b = { ...a, createdAt: now - 1000 };
    expect(pickWinner(a, b)).toBe(b);
    expect(pickWinner(b, a)).toBe(b);
  });
});

describe('curated content', () => {
  it('every documented discovery is 2006–2026 with an https source; every imagined one is 2027–2046 without', () => {
    for (const d of DISCOVERIES) {
      if (d.era === 'reel') {
        expect(d.year, d.id).toBeGreaterThanOrEqual(2006);
        expect(d.year, d.id).toBeLessThanOrEqual(2026);
        expect(d.source?.url, d.id).toMatch(/^https:\/\//);
      } else {
        expect(d.year, d.id).toBeGreaterThanOrEqual(2027);
        expect(d.year, d.id).toBeLessThanOrEqual(2046);
        expect(d.summary, d.id).toMatch(/^Scénario imaginé/);
      }
    }
    expect(new Set(DISCOVERIES.map((d) => d.id)).size).toBe(DISCOVERIES.length);
  });
});
