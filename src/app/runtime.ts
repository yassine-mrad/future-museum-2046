import * as Y from 'yjs';
import { ExhibitionRepository } from '../domain/exhibitions';
import { CapsuleRepository, RecordStore, VotingRepository } from '../domain/records';
import type { Person } from '../domain/schemas';
import { createStore, type Store } from '../lib/store';
import { randomPseudonym } from '../lib/text';
import { navigate } from '../lib/router';
import { t } from '../i18n';
import { PeerConnectionManager } from '../p2p/connection';
import { PresenceService } from '../services/presence';
import { TourService } from '../services/tour';
import { openDatabase, type LocalUser, type MuseumDB } from '../storage/db';
import { YDocPersistence } from '../storage/ydoc-persistence';
import { CollaborationSyncService } from '../sync/collaboration-sync';

export const DEFAULT_ROOM = 'agora';
export const ROOM_CODE = /^[a-z0-9-]{3,40}$/;

export interface Settings {
  /** Explicit choice to join the live P2P museum (WebRTC reveals the IP address to connected peers). */
  p2p: 'yes' | 'no' | 'ask';
  roomCode: string;
  /** Records or exhibitions this visitor chose to hide on this device (local moderation). */
  hidden: string[];
}

export interface Runtime {
  db: MuseumDB;
  doc: Y.Doc;
  persistence: YDocPersistence;
  exhibitions: ExhibitionRepository;
  records: RecordStore;
  capsules: CapsuleRepository;
  voting: VotingRepository;
  sync: CollaborationSyncService;
  connection: PeerConnectionManager;
  presence: PresenceService;
  tours: TourService;
  user: Store<LocalUser>;
  settings: Store<Settings>;
  storageError: Store<string | undefined>;
  person(): Person;
  updateUser(p: Partial<Pick<LocalUser, 'name' | 'anonymous' | 'hue'>>): Promise<void>;
  updateSettings(p: Partial<Settings>): Promise<void>;
  joinLive(roomCode?: string): Promise<void>;
  leaveLive(): Promise<void>;
  wipeLocalData(): Promise<void>;
}

export async function createRuntime(dbName?: string): Promise<Runtime> {
  const storageError = createStore<string | undefined>(undefined);
  const db = openDatabase(dbName);
  const doc = new Y.Doc();
  const persistence = new YDocPersistence(db, doc, 'museum', (e) => {
    console.error(e);
    storageError.set(quotaMessage(e));
  });
  const exhibitions = new ExhibitionRepository(doc);
  const records = new RecordStore(db);
  const sync = new CollaborationSyncService(doc, records, db);

  let me = await db.localUser.get('me');
  if (!me) {
    me = { id: 'me', userKey: crypto.randomUUID(), name: randomPseudonym(), hue: Math.floor(Math.random() * 360), anonymous: false, createdAt: Date.now() };
    await db.localUser.put(me);
  }
  const user = createStore<LocalUser>(me);

  const saved = (await db.settings.get('settings'))?.value as Partial<Settings> | undefined;
  const fromUrl = new URLSearchParams(location.search).get('salon')?.toLowerCase();
  const settings = createStore<Settings>({
    p2p: saved?.p2p ?? 'ask',
    roomCode: fromUrl && ROOM_CODE.test(fromUrl) ? fromUrl : saved?.roomCode ?? DEFAULT_ROOM,
    hidden: saved?.hidden ?? [],
  });

  await Promise.all([persistence.load(), records.load(), sync.loadStatus()]);

  const connection = new PeerConnectionManager();
  const presence = new PresenceService();
  const tours = new TourService(navigate);
  connection.register(sync.attach);
  connection.register(presence.attach);
  connection.register(tours.attach);

  const person = (): Person => {
    const u = user.get();
    return { key: u.userKey, name: u.anonymous ? t.common.anonymous : u.name };
  };
  tours.setSelf(person());

  const rt: Runtime = {
    db, doc, persistence, exhibitions, records, sync, connection, presence, tours, user, settings, storageError,
    capsules: new CapsuleRepository(records),
    voting: new VotingRepository(records),
    person,
    async updateUser(p) {
      const next = { ...user.get(), ...p };
      await db.localUser.put(next);
      user.set(next);
      tours.setSelf(person());
    },
    async updateSettings(p) {
      const next = { ...settings.get(), ...p };
      await db.settings.put({ key: 'settings', value: next });
      settings.set(next);
    },
    async joinLive(roomCode) {
      const code = roomCode ?? settings.get().roomCode;
      if (!ROOM_CODE.test(code)) throw new Error('Code de salon invalide : 3 à 40 caractères, lettres minuscules, chiffres et tirets.');
      await rt.updateSettings({ p2p: 'yes', roomCode: code });
      await connection.connect(code);
    },
    async leaveLive() {
      await rt.updateSettings({ p2p: 'no' });
      await connection.disconnect();
    },
    async wipeLocalData() {
      await connection.disconnect();
      persistence.destroy();
      db.close();
      await db.delete();
      sessionStorage.clear();
    },
  };

  if (settings.get().p2p === 'yes') void connection.connect(settings.get().roomCode);
  return rt;
}

function quotaMessage(e: unknown): string {
  const name = (e as { name?: string; inner?: { name?: string } })?.inner?.name ?? (e as { name?: string })?.name;
  return name === 'QuotaExceededError'
    ? 'Espace de stockage plein : vos dernières modifications n’ont pas pu être enregistrées. Exportez vos données puis libérez de l’espace.'
    : 'Une écriture locale a échoué. Exportez vos données par précaution.';
}

/** Asks the browser not to evict our storage. Browsers may still refuse; the UI shows the answer. */
export async function requestPersistence(): Promise<boolean | undefined> {
  if (!navigator.storage?.persist) return undefined;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
