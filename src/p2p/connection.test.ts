import { describe, expect, it, vi } from 'vitest';
import type { RoomError } from 'trystero';
import { PeerConnectionManager } from './connection';
import { LoopbackNetwork } from './loopback';

function setup() {
  const net = new LoopbackNetwork();
  const errors: Array<(e: RoomError) => void> = [];
  let joins = 0;
  const manager = new PeerConnectionManager(async (_room, onError) => {
    joins++;
    errors.push(onError);
    return { raw: net.join(`self-${joins}`) };
  });
  return { net, manager, errors, joins: () => joins };
}

describe('PeerConnectionManager', () => {
  it('does not drop live peer connections when the browser reports it is back online', async () => {
    const { net, manager, joins } = setup();
    await manager.connect('salle');
    net.join('other');
    await vi.waitFor(() => expect(manager.current?.peers()).toEqual(['other']));
    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 20));
    expect(joins()).toBe(1);
    expect(manager.current?.peers()).toEqual(['other']);
  });

  it('rejoins on "online" when no peer is connected', async () => {
    const { manager, joins } = setup();
    await manager.connect('salle');
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(joins()).toBe(2));
  });

  it('retries with backoff when signaling relays fail at startup', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { manager, errors, joins } = setup();
    await manager.connect('salle');
    errors[0]!({ code: 'relay-failed', message: 'down', appId: 'a', roomId: 'r' } as RoomError);
    expect(manager.state.get().status).toBe('error');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(joins()).toBe(2);
    vi.useRealTimers();
  });
});
