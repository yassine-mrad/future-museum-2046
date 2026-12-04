import type { Room, RoomError } from 'trystero';

export const APP_ID = 'future-museum-2046/nuit-de-l-info-2026';
/** Upper bound for any single incoming transfer: the largest channel cap (the sync-up handshake diff, which can carry images). */
export const MAX_RECEIVE_BYTES = 16 * 1024 * 1024;

export interface SignalingInfo {
  strategy: 'nostr' | 'ws-relay';
  relays: string[];
  description: string;
}

/**
 * SignalingAdapter. Chooses how peers FIND each other; it never carries museum data.
 * - default: Trystero's Nostr strategy (public Nostr relays carry encrypted SDP/ICE only)
 * - VITE_SIGNAL_URL set at build time: a self-hosted Trystero ws-relay (npm run signal), used for
 *   offline LAN demos and reproducible tests. Same rule: signaling only.
 */
export function signalingInfo(): SignalingInfo {
  const url = import.meta.env.VITE_SIGNAL_URL as string | undefined;
  if (url) return { strategy: 'ws-relay', relays: [url], description: 'Relais de signalisation local (ws-relay)' };
  return { strategy: 'nostr', relays: [], description: 'Relais publics Nostr (via Trystero)' };
}

export async function joinSignalingRoom(roomCode: string, onError: (e: RoomError) => void): Promise<{ room: Room; info: SignalingInfo }> {
  const info = signalingInfo();
  const base = {
    appId: APP_ID,
    // Encrypts SDP/ICE so relay operators can't read handshakes. Derived from the room code,
    // which is shared in invite links: it is an access filter, not a secret.
    password: `fm2046:${roomCode}`,
    maxReceiveBytes: MAX_RECEIVE_BYTES,
  };
  let room: Room;
  if (info.strategy === 'ws-relay') {
    const { joinRoom } = await import('@trystero-p2p/ws-relay');
    room = joinRoom({ ...base, relayConfig: { urls: info.relays } }, roomCode) as unknown as Room;
  } else {
    const { joinRoom, defaultRelayUrls } = await import('trystero');
    info.relays = defaultRelayUrls.slice(0, 8);
    room = joinRoom(base, roomCode);
  }
  room.onError(onError);
  return { room, info };
}
