// Local WebRTC *signaling* relay for demos and reproducible tests.
// It only forwards encrypted SDP offers/answers and ICE candidates between browsers that
// subscribe to the same hashed topic. Museum data never passes through it: once two peers
// are connected, everything travels over their direct WebRTC DataChannel.
import { createWsRelayServer } from '@trystero-p2p/ws-relay/server';

const port = Number(process.env.SIGNAL_PORT ?? 8787);
const server = createWsRelayServer({ port, host: '127.0.0.1', maxPayload: 64 * 1024 });
await server.ready;
console.log(`[signal] Trystero ws-relay signaling on ws://127.0.0.1:${port} (signaling only)`);
const stop = () => server.close().then(() => process.exit(0));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
