import { PresenceSchema, type Presence } from '../domain/schemas';
import { createStore } from '../lib/store';
import type { Channel, CollaborationTransport, PeerId, RouteKind } from '../p2p/types';

export interface Visitor extends Presence {
  peerId: PeerId;
  since: number;
  route?: RouteKind;
}

export interface Notice {
  id: string;
  text: string;
  at: number;
}

/**
 * PresenceService: who is here and where. Presence is EPHEMERAL: kept in memory only,
 * sent on change and to newcomers, forgotten when a peer leaves. It is never persisted.
 */
export class PresenceService {
  readonly visitors = createStore<Record<PeerId, Visitor>>({});
  readonly notices = createStore<Notice[]>([]);
  private me?: Presence;
  private channel?: Channel<Presence>;
  private transport?: CollaborationTransport;
  private debounce?: ReturnType<typeof setTimeout>;

  setSelf(p: Presence) {
    const changed = JSON.stringify(p) !== JSON.stringify(this.me);
    this.me = p;
    if (!changed) return;
    clearTimeout(this.debounce);
    this.debounce = setTimeout(() => this.channel?.broadcast(p), 250);
  }

  attach = (t: CollaborationTransport): (() => void) => {
    this.transport = t;
    const ch = t.channel<Presence>({
      name: 'presence', kind: 'json', maxBytes: 2048, rate: { perSecond: 5, burst: 20 },
      parse: (d) => { const r = PresenceSchema.safeParse(d); return r.success ? r.data : undefined; },
    });
    this.channel = ch;
    const offs = [
      t.onPeerJoin((p) => {
        if (this.me) ch.sendTo(p, this.me);
        setTimeout(() => void this.refreshRoute(p), 1500);
      }),
      t.onPeerLeave((p) => {
        const v = this.visitors.get()[p];
        this.visitors.set((all) => { const { [p]: _gone, ...rest } = all; void _gone; return rest; });
        if (v) this.notify(`${v.name} a quitté le musée`);
      }),
      ch.onMessage((presence, from) => {
        const prev = this.visitors.get()[from];
        this.visitors.set((all) => ({ ...all, [from]: { ...presence, peerId: from, since: prev?.since ?? Date.now(), route: prev?.route } }));
        if (!prev) this.notify(`${presence.name} vient d’entrer dans le musée`);
      }),
    ];
    if (this.me) ch.broadcast(this.me);
    return () => {
      offs.forEach((o) => o());
      this.channel = undefined;
      this.transport = undefined;
      this.visitors.set({});
    };
  };

  /** Asks WebRTC which candidate pair carries this peer's data: host/srflx = direct, relay = TURN. */
  async refreshRoute(p: PeerId) {
    const route = await this.transport?.route(p);
    if (!route) return;
    this.visitors.set((all) => (all[p] ? { ...all, [p]: { ...all[p], route } } : all));
  }

  notify(text: string) {
    const n = { id: crypto.randomUUID(), text, at: Date.now() };
    this.notices.set((list) => [...list.slice(-4), n]);
    setTimeout(() => this.notices.set((list) => list.filter((x) => x.id !== n.id)), 6000);
  }
}
