/**
 * Transport-independent P2P contracts. Trystero is one implementation (trystero-transport.ts);
 * the loopback network (loopback.ts) is another, used only by unit tests.
 */
export type PeerId = string;
export type RouteKind = 'host' | 'srflx' | 'prflx' | 'relay' | 'multi-hop' | 'unknown';
export type JsonPayload = null | boolean | number | string | JsonPayload[] | { [k: string]: JsonPayload };

/** What a P2P library adapter must provide. No validation happens at this level. */
export interface RawChannel {
  send(data: Uint8Array | JsonPayload, target?: PeerId): Promise<void>;
  onMessage(cb: (data: unknown, from: PeerId) => void): () => void;
}

export interface RawTransport {
  readonly name: string;
  channel(name: string): RawChannel;
  onPeerJoin(cb: (peerId: PeerId) => void): () => void;
  onPeerLeave(cb: (peerId: PeerId) => void): () => void;
  route(peerId: PeerId): Promise<RouteKind>;
  leave(): Promise<void>;
}

/** A validated, rate-limited message channel (one per message purpose). */
export interface Channel<T> {
  broadcast(data: T): void;
  sendTo(peerId: PeerId, data: T): void;
  onMessage(cb: (data: T, from: PeerId) => void): () => void;
}

export interface ChannelSpec<T> {
  /** Allowlisted channel name (≤ 32 bytes for Trystero). */
  name: ChannelName;
  kind: 'binary' | 'json';
  maxBytes: number;
  /** Returns the typed message, or undefined to reject it. JSON channels must validate with zod here. */
  parse: (data: unknown) => T | undefined;
  /** Token bucket: sustained messages per second and burst size, per peer. */
  rate?: { perSecond: number; burst: number };
}

export const CHANNELS = ['sync-sv', 'sync-up', 'doc-up', 'rec', 'presence', 'tour'] as const;
export type ChannelName = (typeof CHANNELS)[number];

export interface ChannelStats {
  sent: number;
  received: number;
  rejected: number;
  bytesIn: number;
  bytesOut: number;
}

export interface CollaborationTransport {
  channel<T>(spec: ChannelSpec<T>): Channel<T>;
  onPeerJoin(cb: (peerId: PeerId) => void): () => void;
  onPeerLeave(cb: (peerId: PeerId) => void): () => void;
  peers(): PeerId[];
  route(peerId: PeerId): Promise<RouteKind>;
  stats(): Record<string, ChannelStats>;
  isMuted(peerId: PeerId): boolean;
  /** Test-only: sends raw bytes/JSON on a channel without local validation. */
  sendUnchecked(name: ChannelName, data: Uint8Array | JsonPayload): void;
  leave(): Promise<void>;
}
