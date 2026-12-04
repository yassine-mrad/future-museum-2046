import * as Y from 'yjs';
import type { RoomId } from '../content/rooms';
import { cleanText, textDiff } from '../lib/text';
import { createStore } from '../lib/store';
import { t } from '../i18n';
import {
  ExhibitItemSchema,
  ExhibitionSchema,
  ImageDataUrlSchema,
  MAX_IMAGES_PER_EXHIBITION,
  type ExhibitItem,
  type Exhibition,
  type LogEntry,
  type Person,
} from './schemas';

export const REMOTE_ORIGIN = 'remote-peer';
export const LOCAL_ORIGIN = 'local-user';
export const DOC_SCHEMA_VERSION = 1;

type ExMap = Y.Map<unknown>;
export type NewItem =
  | { kind: 'curated'; discoveryId: string; note?: string }
  | { kind: 'custom'; title: string; year: number; era: 'reel' | 'futur'; text: string; image?: string; imageAlt?: string; reference?: string };

/**
 * ExhibitionRepository: the only API the UI uses for shared exhibitions.
 * Storage: one Y.Map per exhibition inside doc.getMap('exhibitions'):
 *   title/description → Y.Text (character-level merge), items → Y.Map<id, JSON> (add/remove by id),
 *   contributors → Y.Map<userKey, JSON>, log → Y.Array<JSON> (append-only change history).
 * Everything read back is validated with zod: peers may have written anything.
 */
export class ExhibitionRepository {
  private readonly root: Y.Map<ExMap>;
  private cache: Exhibition[] = [];
  private dirty = true;
  readonly invalidCount = createStore(0);
  /** exhibitionId → timestamp of the last change received from a peer (drives "live" indicators). */
  readonly remoteActivity = createStore<Record<string, number>>({});
  private readonly listeners = new Set<() => void>();

  constructor(private readonly doc: Y.Doc) {
    this.root = doc.getMap<ExMap>('exhibitions');
    this.root.observeDeep((events, txn) => {
      this.dirty = true;
      if (txn.origin === REMOTE_ORIGIN) {
        const touched: Record<string, number> = {};
        for (const ev of events) {
          const ids = ev.path.length ? [ev.path[0]] : ev.target === this.root ? [...ev.changes.keys.keys()] : [];
          for (const id of ids) if (typeof id === 'string') touched[id] = Date.now();
        }
        this.remoteActivity.set((prev) => ({ ...prev, ...touched }));
      }
      this.listeners.forEach((l) => l());
    });
  }

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  /** Stable snapshot for useSyncExternalStore. */
  list = (): Exhibition[] => {
    if (!this.dirty) return this.cache;
    const out: Exhibition[] = [];
    let invalid = 0;
    this.root.forEach((m, id) => {
      const ex = this.project(id, m);
      if (ex) out.push(ex);
      else invalid++;
    });
    out.sort((a, b) => b.createdAt - a.createdAt);
    this.cache = out;
    this.dirty = false;
    this.invalidCount.set(invalid);
    return out;
  };

  get(id: string): Exhibition | undefined {
    return this.list().find((e) => e.id === id);
  }

  /**
   * Creates an exhibition. `basedOn` + `discoveryIds` make a community copy of a curated collection:
   * the copy and all its pieces are written in one transaction, so peers receive a single update.
   */
  create(input: { title: string; description: string; theme: RoomId; basedOn?: string; discoveryIds?: string[] }, by: Person): string {
    const id = crypto.randomUUID();
    const now = Date.now();
    const title = cleanText(input.title, 120);
    if (!title) throw new Error('Le titre est obligatoire.');
    // Validated before the transaction so an invalid id can't leave a half-written exhibition.
    // addedAt offsets keep the collection's order once items are sorted by date added.
    const seeded = (input.discoveryIds ?? []).map((discoveryId, i) =>
      ExhibitItemSchema.parse({ kind: 'curated', id: crypto.randomUUID(), discoveryId, addedBy: by, addedAt: now + i }));
    this.doc.transact(() => {
      this.doc.getMap('meta').set('schema', DOC_SCHEMA_VERSION);
      const m = new Y.Map<unknown>();
      this.root.set(id, m);
      m.set('id', id);
      m.set('theme', input.theme);
      m.set('createdBy', by);
      m.set('createdAt', now);
      if (input.basedOn) m.set('basedOn', input.basedOn);
      const t = new Y.Text();
      m.set('title', t);
      t.insert(0, title);
      const d = new Y.Text();
      m.set('description', d);
      d.insert(0, cleanText(input.description, 4000));
      const items = new Y.Map<unknown>();
      m.set('items', items);
      for (const item of seeded) items.set(item.id, item);
      m.set('contributors', new Y.Map());
      m.set('log', new Y.Array());
      this.touch(m, by, 'create', title);
    }, LOCAL_ORIGIN);
    return id;
  }

  /** Applies the minimal diff so concurrent edits in different places of the text both survive. */
  editText(id: string, field: 'title' | 'description', next: string, by: Person): void {
    const m = this.root.get(id);
    const t = m?.get(field);
    if (!(t instanceof Y.Text)) return;
    const max = field === 'title' ? 120 : 4000;
    const value = next.slice(0, max);
    const diff = textDiff(t.toString(), value);
    if (!diff) return;
    this.doc.transact(() => {
      if (diff.remove) t.delete(diff.index, diff.remove);
      if (diff.insert) t.insert(diff.index, diff.insert);
      this.addContributor(m!, by);
    }, LOCAL_ORIGIN);
  }

  /** Records one log entry per editing session (called on blur), not one per keystroke. */
  logEdit(id: string, field: 'title' | 'description', by: Person): void {
    const m = this.root.get(id);
    if (m) this.doc.transact(() => this.touch(m, by, field), LOCAL_ORIGIN);
  }

  setTheme(id: string, theme: RoomId, by: Person): void {
    const m = this.root.get(id);
    if (m) this.doc.transact(() => { m.set('theme', theme); this.touch(m, by, 'theme', theme); }, LOCAL_ORIGIN);
  }

  addItem(id: string, input: NewItem, by: Person): string {
    const m = this.root.get(id);
    const items = m?.get('items');
    if (!(items instanceof Y.Map)) throw new Error('Exposition introuvable.');
    if (input.kind === 'custom' && input.image) this.assertImageRoom(id);
    const item = {
      ...input,
      ...(input.kind === 'custom' ? { title: cleanText(input.title, 100), text: cleanText(input.text, 1200), imageAlt: input.imageAlt ? cleanText(input.imageAlt, 200) : undefined } : {}),
      ...(input.kind === 'curated' && input.note ? { note: cleanText(input.note, 500) } : {}),
      id: crypto.randomUUID(),
      addedBy: by,
      addedAt: Date.now(),
    };
    const parsed = ExhibitItemSchema.safeParse(JSON.parse(JSON.stringify(item)));
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Contenu invalide.');
    this.doc.transact(() => {
      items.set(parsed.data.id, parsed.data);
      this.touch(m!, by, 'add-item', parsed.data.kind === 'custom' ? parsed.data.title : parsed.data.discoveryId);
    }, LOCAL_ORIGIN);
    return parsed.data.id;
  }

  /** Sets or clears the visitor cover. The image must already be a compressed, validated data URL. */
  setCover(id: string, cover: { image: string; alt: string } | undefined, by: Person): void {
    const m = this.root.get(id);
    if (!m) throw new Error('Exposition introuvable.');
    if (cover) {
      if (!m.get('cover')) this.assertImageRoom(id);
      const image = ImageDataUrlSchema.parse(cover.image);
      const alt = cleanText(cover.alt, 200);
      if (!alt) throw new Error(t.images.altRequired);
      this.doc.transact(() => { m.set('cover', image); m.set('coverAlt', alt); this.touch(m, by, 'cover'); }, LOCAL_ORIGIN);
    } else {
      this.doc.transact(() => { m.delete('cover'); m.delete('coverAlt'); this.touch(m, by, 'cover'); }, LOCAL_ORIGIN);
    }
  }

  private assertImageRoom(id: string) {
    const ex = this.get(id);
    const count = (ex?.cover ? 1 : 0) + (ex?.items.filter((i) => i.kind === 'custom' && i.image).length ?? 0);
    if (count >= MAX_IMAGES_PER_EXHIBITION) throw new Error(t.images.limit(MAX_IMAGES_PER_EXHIBITION));
  }

  removeItem(id: string, itemId: string, by: Person): void {
    const m = this.root.get(id);
    const items = m?.get('items');
    if (!(items instanceof Y.Map) || !items.has(itemId)) return;
    this.doc.transact(() => {
      items.delete(itemId);
      this.touch(m!, by, 'remove-item');
    }, LOCAL_ORIGIN);
  }

  private addContributor(m: ExMap, by: Person) {
    const c = m.get('contributors');
    if (c instanceof Y.Map && !c.has(by.key)) c.set(by.key, { ...by, firstAt: Date.now() });
  }

  private touch(m: ExMap, by: Person, action: LogEntry['action'], detail?: string) {
    this.addContributor(m, by);
    const log = m.get('log');
    if (log instanceof Y.Array) {
      log.push([{ id: crypto.randomUUID(), at: Date.now(), by, action, ...(detail ? { detail: detail.slice(0, 120) } : {}) }]);
    }
  }

  private project(id: string, m: unknown): Exhibition | undefined {
    if (!(m instanceof Y.Map)) return undefined;
    const items = m.get('items');
    const contributors = m.get('contributors');
    const log = m.get('log');
    const raw = {
      id: m.get('id'),
      title: String(m.get('title') ?? ''),
      description: String(m.get('description') ?? ''),
      theme: m.get('theme'),
      basedOn: m.get('basedOn'),
      cover: m.get('cover'),
      coverAlt: m.get('coverAlt'),
      createdBy: m.get('createdBy'),
      createdAt: m.get('createdAt'),
      // invalid items/log entries are dropped individually so one bad entry doesn't hide the exhibition
      items: items instanceof Y.Map
        ? [...items.values()].flatMap((v) => { const p = ExhibitItemSchema.safeParse(v); return p.success ? [p.data] : []; })
            .sort((a: ExhibitItem, b: ExhibitItem) => a.addedAt - b.addedAt)
        : [],
      contributors: contributors instanceof Y.Map ? [...contributors.values()].sort((a, b) => ((a as { firstAt: number }).firstAt ?? 0) - ((b as { firstAt: number }).firstAt ?? 0)) : [],
      log: log instanceof Y.Array ? log.toArray().slice(-300) : [],
    };
    if (raw.id !== id) return undefined;
    const parsed = ExhibitionSchema.safeParse(raw);
    if (parsed.success) return parsed.data;
    // Fallback: keep the exhibition visible if only its contributor list or log is malformed.
    const lenient = ExhibitionSchema.safeParse({ ...raw, contributors: [], log: [] });
    return lenient.success ? lenient.data : undefined;
  }
}
