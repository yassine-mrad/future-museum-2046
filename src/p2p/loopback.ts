import type { JsonPayload, PeerId, RawChannel, RawTransport, RouteKind } from './types';

/**
 * In-memory network for UNIT TESTS ONLY. It exercises the sync and validation logic,
 * but it is not WebRTC and never counts as proof of peer-to-peer behaviour.
 */
export class LoopbackNetwork {
  private nodes = new Map<PeerId, LoopbackTransport>();

  join(id: PeerId): LoopbackTransport {
    const t = new LoopbackTransport(id, this);
    for (const other of this.nodes.values()) {
      other.emitJoin(id);
      t.emitJoin(other.id);
    }
    this.nodes.set(id, t);
    return t;
  }

  remove(id: PeerId) {
    this.nodes.delete(id);
    for (const other of this.nodes.values()) other.emitLeave(id);
  }

  deliver(from: PeerId, channel: string, data: unknown, target?: PeerId) {
    // structuredClone mimics serialization across the wire; queueMicrotask mimics async delivery
    const copy = data instanceof Uint8Array ? new Uint8Array(data) : structuredClone(data);
    for (const [id, node] of this.nodes) {
      if (id === from || (target && id !== target)) continue;
      queueMicrotask(() => node.emitMessage(channel, copy, from));
    }
  }
}

export class LoopbackTransport implements RawTransport {
  readonly name = 'loopback';
  private joinCbs = new Set<(p: PeerId) => void>();
  private leaveCbs = new Set<(p: PeerId) => void>();
  private msgCbs = new Map<string, Set<(d: unknown, from: PeerId) => void>>();

  constructor(readonly id: PeerId, private readonly net: LoopbackNetwork) {}

  channel(name: string): RawChannel {
    return {
      send: async (data: Uint8Array | JsonPayload, target?: PeerId) => this.net.deliver(this.id, name, data, target),
      onMessage: (cb) => {
        let set = this.msgCbs.get(name);
        if (!set) this.msgCbs.set(name, (set = new Set()));
        set.add(cb);
        return () => set.delete(cb);
      },
    };
  }
  onPeerJoin(cb: (p: PeerId) => void) {
    this.joinCbs.add(cb);
    return () => this.joinCbs.delete(cb);
  }
  onPeerLeave(cb: (p: PeerId) => void) {
    this.leaveCbs.add(cb);
    return () => this.leaveCbs.delete(cb);
  }
  async route(): Promise<RouteKind> {
    return 'unknown';
  }
  async leave() {
    this.net.remove(this.id);
  }
  emitJoin(p: PeerId) {
    queueMicrotask(() => this.joinCbs.forEach((cb) => cb(p)));
  }
  emitLeave(p: PeerId) {
    this.leaveCbs.forEach((cb) => cb(p));
  }
  emitMessage(channel: string, data: unknown, from: PeerId) {
    this.msgCbs.get(channel)?.forEach((cb) => cb(data, from));
  }
}
