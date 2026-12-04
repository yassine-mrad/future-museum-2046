import type { RoomError } from 'trystero';
import { createStore } from '../lib/store';
import { createGuardedTransport } from './guarded-transport';
import { joinSignalingRoom, type SignalingInfo } from './signaling';
import { TrysteroTransport } from './trystero-transport';
import type { CollaborationTransport, RawTransport } from './types';

export type ConnectionStatus = 'off' | 'connecting' | 'online' | 'offline' | 'error';

export interface ConnectionState {
  status: ConnectionStatus;
  roomCode: string;
  signaling?: SignalingInfo;
  /** Last problem worth showing to the visitor, in plain French. */
  issue?: string;
  turnMissing?: boolean;
  rejectedMessages: number;
}

type Attach = (t: CollaborationTransport) => () => void;
type RawFactory = (roomCode: string, onError: (e: RoomError) => void) => Promise<{ raw: RawTransport; info?: SignalingInfo }>;

const defaultFactory: RawFactory = async (roomCode, onError) => {
  const { room, info } = await joinSignalingRoom(roomCode, onError);
  return { raw: new TrysteroTransport(room), info };
};

/**
 * PeerConnectionManager: owns the single active room. Joins, leaves, reconnects with backoff,
 * and hands a validated CollaborationTransport to every registered service.
 */
export class PeerConnectionManager {
  readonly state = createStore<ConnectionState>({ status: 'off', roomCode: '', rejectedMessages: 0 });
  private transport?: CollaborationTransport;
  private attachments = new Set<Attach>();
  private detachers: Array<() => void> = [];
  private queue: Promise<void> = Promise.resolve();
  private wanted = false;
  private retry = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly factory: RawFactory = defaultFactory) {
    if (typeof window !== 'undefined') {
      // Rejoin only if the network change left us without peers: DataChannels that survived a blip don't need signaling.
      window.addEventListener('online', () => this.wanted && !this.current?.peers().length && this.connect(this.state.get().roomCode));
      window.addEventListener('offline', () => this.wanted && this.patch({ status: 'offline', issue: 'Hors ligne : vos contributions restent enregistrées sur cet appareil.' }));
      window.addEventListener('pagehide', () => void this.transport?.leave());
    }
  }

  get current(): CollaborationTransport | undefined {
    return this.transport;
  }

  /** Registers a service; it is attached to the current transport and to every future one. */
  register(attach: Attach): () => void {
    this.attachments.add(attach);
    if (this.transport) this.detachers.push(attach(this.transport));
    return () => this.attachments.delete(attach);
  }

  connect(roomCode: string): Promise<void> {
    this.wanted = true;
    clearTimeout(this.retryTimer);
    return (this.queue = this.queue.then(() => this.doConnect(roomCode)).catch((e) => this.fail(e)));
  }

  disconnect(): Promise<void> {
    this.wanted = false;
    clearTimeout(this.retryTimer);
    return (this.queue = this.queue.then(async () => {
      await this.teardown();
      this.patch({ status: 'off', issue: undefined });
    }));
  }

  private async doConnect(roomCode: string) {
    await this.teardown();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.patch({ status: 'offline', roomCode, issue: 'Hors ligne : la connexion aux autres visiteurs reprendra au retour du réseau.' });
      return;
    }
    this.patch({ status: 'connecting', roomCode, issue: undefined, turnMissing: false });
    const { raw, info } = await this.factory(roomCode, (e) => this.onRoomError(e));
    const t = createGuardedTransport(raw, () => this.state.set((s) => ({ ...s, rejectedMessages: s.rejectedMessages + 1 })));
    this.transport = t;
    this.detachers = [...this.attachments].map((a) => a(t));
    this.retry = 0;
    this.patch({ status: 'online', signaling: info });
  }

  private async teardown() {
    this.detachers.splice(0).forEach((d) => d());
    const t = this.transport;
    this.transport = undefined;
    if (t) await t.leave().catch(() => undefined);
  }

  private onRoomError(e: RoomError) {
    switch (e.code) {
      case 'peer-connect-failed':
        this.patch({
          issue: e.turnConfigured
            ? 'Connexion directe impossible avec un visiteur, même via le relais TURN.'
            : 'Un réseau bloque la connexion directe avec un visiteur. Aucun relais TURN n’est configuré : vos données ne transitent jamais par un serveur.',
          turnMissing: !e.turnConfigured,
        });
        break;
      case 'decrypt-failed':
        this.patch({ issue: 'Un visiteur utilise une autre version du salon : la poignée de main a échoué.' });
        break;
      case 'relay-failed':
        this.patch({ status: 'error', issue: 'Impossible de joindre le service de mise en relation. Nouvel essai automatique…' });
        this.scheduleRetry();
        break;
      default:
        this.patch({ issue: `Incident réseau (${e.code}).` });
    }
  }

  private scheduleRetry() {
    if (!this.wanted) return;
    clearTimeout(this.retryTimer);
    const delay = Math.min(30_000, 1000 * 2 ** this.retry++) * (0.8 + Math.random() * 0.4);
    this.retryTimer = setTimeout(() => void this.connect(this.state.get().roomCode), delay);
  }

  private fail(e: unknown) {
    console.error('[p2p]', e);
    this.patch({ status: 'error', issue: 'La connexion pair-à-pair n’a pas pu démarrer. Nouvel essai automatique…' });
    this.scheduleRetry();
  }

  private patch(p: Partial<ConnectionState>) {
    this.state.set((s) => ({ ...s, ...p }));
  }
}
