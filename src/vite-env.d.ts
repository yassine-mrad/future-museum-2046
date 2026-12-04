/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** Optional self-hosted Trystero ws-relay URL (signaling only). Default: public Nostr relays. */
  readonly VITE_SIGNAL_URL?: string;
  /** '1' exposes window.__fm test hooks. Never set for production builds. */
  readonly VITE_E2E?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
declare module '@fontsource-variable/big-shoulders-display/wght';
declare module '@fontsource-variable/literata/wght';
