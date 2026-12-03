import { CHANNELS, type Channel, type ChannelSpec, type ChannelStats, type CollaborationTransport, type JsonPayload, type PeerId, type RawTransport } from './types';

const MUTE_AFTER_REJECTIONS = 25;
const DEFAULT_RATE = { perSecond: 30, burst: 120 };

class TokenBucket {
  private tokens: number;
  private last = Date.now();
  constructor(private readonly perSecond: number, private readonly burst: number) {
    this.tokens = burst;
  }
  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

function byteSize(data: unknown): number {
  if (data instanceof Uint8Array) return data.byteLength;
  try {
    return new TextEncoder().encode(JSON.stringify(data)).byteLength;
  } catch {
    return Infinity;
  }
}

/** Cheap fingerprint (FNV-1a over the serialized message) for duplicate detection on JSON channels. */
function fingerprint(from: string, data: unknown): string {
  const s = from + '|' + JSON.stringify(data);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + ':' + s.length;
}

/**
 * Wraps any RawTransport with the security rules that every incoming peer message goes through:
 * channel allowlist → per-peer rate limit → size cap → type check → schema validation → duplicate filter.
 * Peers that keep sending invalid data are muted for the rest of the session.
 */
export function createGuardedTransport(raw: RawTransport, onReject?: (channel: string, from: PeerId, reason: string) => void): CollaborationTransport {
  const peers = new Set<PeerId>();
  const stats: Record<string, ChannelStats> = {};
  const rejections = new Map<PeerId, number>();
  const muted = new Set<PeerId>();
  const offs: Array<() => void> = [];
  const joinCbs = new Set<(p: PeerId) => void>();
  const leaveCbs = new Set<(p: PeerId) => void>();
  const rawChannels = new Map<string, ReturnType<RawTransport['channel']>>();

  const statOf = (name: string) => (stats[name] ??= { sent: 0, received: 0, rejected: 0, bytesIn: 0, bytesOut: 0 });
  const rawChannel = (name: string) => {
    let ch = rawChannels.get(name);
    if (!ch) rawChannels.set(name, (ch = raw.channel(name)));
    return ch;
  };

  offs.push(
    raw.onPeerJoin((p) => {
      if (peers.has(p)) return; // duplicate join notification for an existing connection
      peers.add(p);
      joinCbs.forEach((cb) => cb(p));
    }),
    raw.onPeerLeave((p) => {
      if (!peers.delete(p)) return;
      leaveCbs.forEach((cb) => cb(p));
    }),
  );

  const reject = (name: string, from: PeerId, reason: string) => {
    statOf(name).rejected++;
    const n = (rejections.get(from) ?? 0) + 1;
    rejections.set(from, n);
    if (n >= MUTE_AFTER_REJECTIONS) muted.add(from);
    onReject?.(name, from, reason);
  };

  return {
    channel<T>(spec: ChannelSpec<T>): Channel<T> {
      if (!(CHANNELS as readonly string[]).includes(spec.name)) throw new Error(`Canal non autorisé : ${spec.name}`);
      const ch = rawChannel(spec.name);
      const rate = spec.rate ?? DEFAULT_RATE;
      const buckets = new Map<PeerId, TokenBucket>();
      const seen = new Map<string, number>();
      const listeners = new Set<(d: T, from: PeerId) => void>();
      const st = statOf(spec.name);

      offs.push(
        ch.onMessage((data, from) => {
          if (muted.has(from)) return reject(spec.name, from, 'pair ignoré');
          let bucket = buckets.get(from);
          if (!bucket) buckets.set(from, (bucket = new TokenBucket(rate.perSecond, rate.burst)));
          if (!bucket.take()) return reject(spec.name, from, 'débit trop élevé');
          const size = byteSize(data);
          if (size > spec.maxBytes) return reject(spec.name, from, `taille ${size} > ${spec.maxBytes}`);
          if (spec.kind === 'binary' ? !(data instanceof Uint8Array) : data instanceof Uint8Array) return reject(spec.name, from, 'type inattendu');
          let parsed: T | undefined;
          try {
            parsed = spec.parse(data);
          } catch {
            parsed = undefined;
          }
          if (parsed === undefined) return reject(spec.name, from, 'schéma invalide');
          if (spec.kind === 'json') {
            const fp = fingerprint(from, data);
            const now = Date.now();
            if ((seen.get(fp) ?? 0) > now - 10_000) return; // exact duplicate within 10 s: drop silently
            seen.set(fp, now);
            if (seen.size > 2000) for (const [k, t] of seen) if (t < now - 10_000) seen.delete(k);
          }
          st.received++;
          st.bytesIn += size;
          listeners.forEach((l) => l(parsed as T, from));
        }),
      );

      const send = (data: T, target?: PeerId) => {
        if (target === undefined && peers.size === 0) return;
        const size = byteSize(data);
        if (size > spec.maxBytes) {
          console.warn(`[p2p] message trop gros sur ${spec.name} (${size} octets), non envoyé`);
          return;
        }
        st.sent++;
        st.bytesOut += size * (target ? 1 : peers.size);
        ch.send(data as Uint8Array | JsonPayload, target).catch((e) => console.warn(`[p2p] envoi ${spec.name} échoué`, e));
      };

      return {
        broadcast: (d) => send(d),
        sendTo: (p, d) => send(d, p),
        onMessage(cb) {
          listeners.add(cb);
          return () => listeners.delete(cb);
        },
      };
    },
    onPeerJoin(cb) {
      joinCbs.add(cb);
      return () => joinCbs.delete(cb);
    },
    onPeerLeave(cb) {
      leaveCbs.add(cb);
      return () => leaveCbs.delete(cb);
    },
    peers: () => [...peers],
    route: (p) => raw.route(p),
    stats: () => structuredClone(stats),
    isMuted: (p) => muted.has(p),
    sendUnchecked(name, data) {
      void rawChannel(name).send(data);
    },
    async leave() {
      offs.splice(0).forEach((off) => off());
      peers.clear();
      await raw.leave();
    },
  };
}
