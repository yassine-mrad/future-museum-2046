import type { ChannelName, JsonPayload } from '../p2p/types';
import type { Runtime } from './runtime';

/**
 * E2E-only inspection hooks (VITE_E2E=1). They read state and inject raw messages for the
 * malformed-message test; they never bypass validation on the receiving side.
 */
export function installTestHooks(rt: Runtime) {
  const w = window as unknown as Record<string, unknown>;
  w.__fm = {
    peers: () => rt.connection.current?.peers() ?? [],
    status: () => rt.connection.state.get().status,
    routes: async () => {
      const t = rt.connection.current;
      if (!t) return {};
      const out: Record<string, string> = {};
      for (const p of t.peers()) out[p] = await t.route(p);
      return out;
    },
    stats: () => rt.connection.current?.stats() ?? {},
    rejected: () => rt.connection.state.get().rejectedMessages,
    exhibitions: () => rt.exhibitions.list(),
    docJSON: () => rt.doc.getMap('exhibitions').toJSON(),
    /** Key-order-independent serialization: Y.Map key order depends on integration order, values must not. */
    docCanonical: () => canonical(rt.doc.getMap('exhibitions').toJSON()),
    records: () => rt.records.snapshot.get(),
    sendRaw: (channel: ChannelName, data: JsonPayload | number[]) =>
      rt.connection.current?.sendUnchecked(channel, Array.isArray(data) && data.every((n) => typeof n === 'number') ? new Uint8Array(data as number[]) : (data as JsonPayload)),
    leave: () => rt.connection.disconnect(),
    join: () => rt.connection.connect(rt.settings.get().roomCode),
    flush: () => rt.persistence.flush(),
  };
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}
