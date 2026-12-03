import type { Room } from 'trystero';
import type { JsonPayload, PeerId, RawChannel, RawTransport, RouteKind } from './types';

/** Reads the selected ICE candidate pair from WebRTC stats (MDN: RTCStatsReport). 'relay' means TURN. */
export async function routeOfConnection(pc: RTCPeerConnection): Promise<RouteKind> {
  const stats = await pc.getStats();
  let pairId: string | undefined;
  stats.forEach((s) => {
    if (s.type === 'transport' && s.selectedCandidatePairId) pairId = s.selectedCandidatePairId;
  });
  if (!pairId) {
    stats.forEach((s) => {
      if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') pairId = s.id;
    });
  }
  const pair = pairId ? stats.get(pairId) : undefined;
  const local = pair ? stats.get(pair.localCandidateId) : undefined;
  const remote = pair ? stats.get(pair.remoteCandidateId) : undefined;
  const types = [local?.candidateType, remote?.candidateType];
  if (types.includes('relay')) return 'relay';
  const t = local?.candidateType as RouteKind | undefined;
  return t && ['host', 'srflx', 'prflx'].includes(t) ? t : 'unknown';
}

/** RawTransport over a Trystero 0.27 room. One Trystero action per channel name. */
export class TrysteroTransport implements RawTransport {
  readonly name = 'trystero';
  constructor(private readonly room: Room) {}

  channel(name: string): RawChannel {
    const action = this.room.makeAction(name);
    return {
      send: (data: Uint8Array | JsonPayload, target?: PeerId) => action.send(data, target ? { target } : undefined),
      onMessage: (cb) => action.onMessage((data, ctx) => cb(data, ctx.peerId)),
    };
  }

  onPeerJoin(cb: (p: PeerId) => void) {
    return this.room.onPeerJoin(({ peerId }) => cb(peerId));
  }

  onPeerLeave(cb: (p: PeerId) => void) {
    return this.room.onPeerLeave(({ peerId }) => cb(peerId));
  }

  async route(peerId: PeerId): Promise<RouteKind> {
    const info = this.room.getPeers()[peerId];
    if (!info) return 'unknown';
    if (!info.direct || !info.connection) return 'multi-hop';
    try {
      return await routeOfConnection(info.connection);
    } catch {
      return 'unknown';
    }
  }

  leave() {
    return this.room.leave();
  }
}
