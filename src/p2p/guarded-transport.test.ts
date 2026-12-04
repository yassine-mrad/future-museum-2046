import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createGuardedTransport } from './guarded-transport';
import { LoopbackNetwork } from './loopback';

const tick = () => new Promise((r) => setTimeout(r, 20));
const Msg = z.object({ v: z.literal(1), text: z.string().max(20) });

function pair() {
  const net = new LoopbackNetwork();
  const a = createGuardedTransport(net.join('A'));
  const b = createGuardedTransport(net.join('B'));
  const spec = { name: 'presence' as const, kind: 'json' as const, maxBytes: 200, rate: { perSecond: 1, burst: 5 }, parse: (d: unknown) => Msg.safeParse(d).data };
  return { a, b, ca: a.channel(spec), cb: b.channel(spec) };
}

describe('guarded transport', () => {
  it('refuses channels outside the allowlist', () => {
    const t = createGuardedTransport(new LoopbackNetwork().join('A'));
    // @ts-expect-error — deliberately not an allowed channel
    expect(() => t.channel({ name: 'eval', kind: 'json', maxBytes: 10, parse: () => 1 })).toThrow(/non autorisé/);
  });

  it('delivers valid messages, drops exact duplicates, rejects invalid ones', async () => {
    const { a, b, ca, cb } = pair();
    await tick();
    const got: string[] = [];
    cb.onMessage((m) => got.push(m.text));
    ca.broadcast({ v: 1, text: 'bonjour' });
    ca.broadcast({ v: 1, text: 'bonjour' }); // duplicate within 10 s
    a.sendUnchecked('presence', { v: 1, text: 'x'.repeat(500) }); // too big
    a.sendUnchecked('presence', { v: 9, text: 'ok' }); // wrong version
    a.sendUnchecked('presence', new Uint8Array([1, 2, 3])); // wrong type
    await tick();
    expect(got).toEqual(['bonjour']);
    expect(b.stats().presence).toMatchObject({ received: 1, rejected: 3 });
  });

  it('rate-limits a flooding peer and eventually mutes it', async () => {
    const { a, b, cb } = pair();
    await tick();
    let n = 0;
    cb.onMessage(() => n++);
    for (let i = 0; i < 40; i++) a.sendUnchecked('presence', { v: 1, text: `m${i}` });
    await tick();
    expect(n).toBe(5); // burst size
    expect(b.isMuted('A')).toBe(true); // 35 rejections ≥ mute threshold
  });

  it('tracks peers without duplicates and forgets them on leave', async () => {
    const net = new LoopbackNetwork();
    const a = createGuardedTransport(net.join('A'));
    const b = createGuardedTransport(net.join('B'));
    await tick();
    expect(a.peers()).toEqual(['B']);
    await b.leave();
    await tick();
    expect(a.peers()).toEqual([]);
  });
});
