import * as Y from 'yjs';
import { z } from 'zod';
import type { RecordStore } from '../domain/records';
import type { MuseumDB } from './db';

export const BACKUP_FORMAT = 'future-museum-2046-backup';
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

const BackupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  v: z.literal(1),
  exportedAt: z.number(),
  ydoc: z.string().max(MAX_BACKUP_BYTES),
  records: z.array(z.unknown()).max(200_000),
});

const toBase64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Everything the visitor owns that is shareable: the exhibitions document and all records. Presence and settings are not included. */
export async function exportBackup(doc: Y.Doc, db: MuseumDB): Promise<Blob> {
  const [capsules, votes, reactions] = await Promise.all([db.capsules.toArray(), db.votes.toArray(), db.reactions.toArray()]);
  const payload = {
    format: BACKUP_FORMAT,
    v: 1,
    exportedAt: Date.now(),
    ydoc: toBase64(Y.encodeStateAsUpdate(doc)),
    records: [...capsules, ...votes, ...reactions],
  };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

/** Import MERGES (CRDT merge + set union): importing the same file twice changes nothing; nothing is ever deleted. */
export async function importBackup(file: Blob, doc: Y.Doc, records: RecordStore): Promise<{ records: number }> {
  if (file.size > MAX_BACKUP_BYTES) throw new Error('Fichier trop volumineux (20 Mo maximum).');
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new Error('Ce fichier n’est pas une sauvegarde valide.');
  }
  const parsed = BackupSchema.safeParse(json);
  if (!parsed.success) throw new Error('Ce fichier n’est pas une sauvegarde du Future Museum 2046.');
  const update = fromBase64(parsed.data.ydoc);
  try {
    Y.decodeUpdate(update);
    Y.applyUpdate(doc, update, 'import');
  } catch {
    throw new Error('Les expositions de cette sauvegarde sont illisibles.');
  }
  const added = await records.merge(parsed.data.records);
  return { records: added };
}
