import { z } from 'zod';
import { ROOM_IDS } from '../content/rooms';
import { discoveryById } from '../content/discoveries';

// The strict CSP forbids eval; tell zod not to probe new Function() for its JIT.
z.config({ jitless: true });

/** Protocol version for every peer message. Bump only for incompatible changes. */
export const PROTOCOL_VERSION = 1 as const;

export const MIN_TIME = Date.UTC(2026, 0, 1);
const timestamp = z.number().int().min(MIN_TIME).refine((t) => t < Date.now() + 24 * 3600_000, 'date dans le futur');
const uuid = z.uuid();
const text = (min: number, max: number) => z.string().trim().min(min).max(max);

export const PersonSchema = z.object({ key: uuid, name: text(1, 40) });
export type Person = z.infer<typeof PersonSchema>;

// ── Capsules, votes, reactions: immutable records, synced as a grow-only set ──
export const CAPSULE_THEMES = ['faim', 'energie', 'oceans', 'lien', 'sante', 'savoir', 'autre'] as const;
export type CapsuleTheme = (typeof CAPSULE_THEMES)[number];

export const CapsuleSchema = z.object({
  kind: z.literal('capsule'),
  v: z.literal(1),
  id: uuid,
  message: text(3, 280),
  theme: z.enum(CAPSULE_THEMES),
  author: PersonSchema,
  createdAt: timestamp,
});
export type Capsule = z.infer<typeof CapsuleSchema>;

export const REACTION_TYPES = ['espoir', 'inspirant', 'solidaire', 'merci'] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];

export const ReactionSchema = z
  .object({
    kind: z.literal('reaction'),
    v: z.literal(1),
    id: z.string().max(120),
    /** Target id: a capsule or a community exhibition (both UUIDs). Name kept for protocol v1 compatibility. */
    capsuleId: uuid,
    type: z.enum(REACTION_TYPES),
    userKey: uuid,
    createdAt: timestamp,
  })
  .refine((r) => r.id === reactionId(r.capsuleId, r.type, r.userKey), 'id de réaction incohérent');
export type Reaction = z.infer<typeof ReactionSchema>;
export const reactionId = (capsuleId: string, type: string, userKey: string) => `${capsuleId}:${type}:${userKey}`;

export const VoteSchema = z
  .object({
    kind: z.literal('vote'),
    v: z.literal(1),
    id: z.string().max(120),
    discoveryId: z.string().max(60).refine((id) => !!discoveryById(id), 'découverte inconnue'),
    voterKey: uuid,
    createdAt: timestamp,
  })
  .refine((r) => r.id === voteId(r.discoveryId, r.voterKey), 'id de vote incohérent');
export type Vote = z.infer<typeof VoteSchema>;
/** Deterministic id: one vote per (discovery, local identity), duplicates collapse on merge. */
export const voteId = (discoveryId: string, voterKey: string) => `${discoveryId}:${voterKey}`;

export type SharedRecord = Capsule | Reaction | Vote;

// ── Exhibitions (projected out of the Y.Doc, validated on read) ──
const IMAGE_DATA_URL = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/;
export const MAX_IMAGE_DATA_URL = 110_000;
/** Cover + piece images per exhibition. Keeps one exhibition well under the sync and storage budget. */
export const MAX_IMAGES_PER_EXHIBITION = 12;
export const ImageDataUrlSchema = z.string().max(MAX_IMAGE_DATA_URL).regex(IMAGE_DATA_URL);

export const ExhibitItemSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('curated'),
    id: uuid,
    discoveryId: z.string().refine((id) => !!discoveryById(id), 'découverte inconnue'),
    note: z.string().max(500).optional(),
    addedBy: PersonSchema,
    addedAt: timestamp,
  }),
  z.object({
    kind: z.literal('custom'),
    id: uuid,
    title: text(2, 100),
    year: z.number().int().min(2006).max(2046),
    era: z.enum(['reel', 'futur']),
    text: z.string().max(1200),
    image: ImageDataUrlSchema.optional(),
    imageAlt: z.string().max(200).optional(),
    reference: z.url({ protocol: /^https$/ }).max(500).optional(),
    addedBy: PersonSchema,
    addedAt: timestamp,
  }),
]);
export type ExhibitItem = z.infer<typeof ExhibitItemSchema>;

export const LOG_ACTIONS = ['create', 'title', 'description', 'add-item', 'remove-item', 'theme', 'cover'] as const;
export const LogEntrySchema = z.object({
  id: uuid,
  at: timestamp,
  by: PersonSchema,
  action: z.enum(LOG_ACTIONS),
  detail: z.string().max(120).optional(),
});
export type LogEntry = z.infer<typeof LogEntrySchema>;

export const ExhibitionSchema = z.object({
  id: uuid,
  title: text(1, 120),
  description: z.string().max(4000),
  theme: z.enum(ROOM_IDS),
  /** Curated collection this community exhibition was copied from (additive field; older peers ignore it). */
  basedOn: z.string().regex(/^collection-[a-z0-9-]+$/).optional(),
  /** Visitor-chosen cover, compressed on their device (additive field). */
  cover: ImageDataUrlSchema.optional(),
  coverAlt: z.string().max(200).optional(),
  createdBy: PersonSchema,
  createdAt: timestamp,
  items: z.array(ExhibitItemSchema),
  contributors: z.array(PersonSchema.extend({ firstAt: timestamp })),
  log: z.array(LogEntrySchema),
});
export type Exhibition = z.infer<typeof ExhibitionSchema>;

// ── Ephemeral P2P messages ──
export const PresenceSchema = z.object({
  v: z.literal(PROTOCOL_VERSION),
  userKey: uuid,
  name: text(1, 40),
  hue: z.number().int().min(0).max(359),
  where: z.object({ path: z.string().max(120), label: z.string().max(120) }),
  tourId: uuid.optional(),
});
export type Presence = z.infer<typeof PresenceSchema>;

export const TourStepSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('welcome') }),
  z.object({ kind: z.literal('room'), roomId: z.enum(ROOM_IDS) }),
  z.object({ kind: z.literal('discovery'), discoveryId: z.string().refine((id) => !!discoveryById(id)) }),
  z.object({ kind: z.literal('quiz'), quizId: uuid, discoveryId: z.string().refine((id) => !!discoveryById(id)) }),
  z.object({ kind: z.literal('end') }),
]);
export type TourStep = z.infer<typeof TourStepSchema>;

const TourInfoSchema = z.object({ id: uuid, title: text(2, 80), guide: PersonSchema, startedAt: timestamp });
export type TourInfo = z.infer<typeof TourInfoSchema>;

export const TourMessageSchema = z.discriminatedUnion('t', [
  z.object({ v: z.literal(1), t: z.literal('announce'), tour: TourInfoSchema, step: TourStepSchema, seq: z.number().int().min(0) }),
  z.object({ v: z.literal(1), t: z.literal('step'), tourId: uuid, step: TourStepSchema, seq: z.number().int().min(0) }),
  z.object({ v: z.literal(1), t: z.literal('join'), tourId: uuid, who: PersonSchema }),
  z.object({ v: z.literal(1), t: z.literal('leave'), tourId: uuid }),
  z.object({ v: z.literal(1), t: z.literal('answer'), tourId: uuid, quizId: uuid, choice: z.number().int().min(2006).max(2046) }),
]);
export type TourMessage = z.infer<typeof TourMessageSchema>;

export const RecordSyncMessageSchema = z.discriminatedUnion('t', [
  z.object({ v: z.literal(1), t: z.literal('have'), ids: z.array(z.string().max(120)).max(20_000) }),
  z.object({ v: z.literal(1), t: z.literal('push'), records: z.array(z.unknown()).max(200) }),
]);
export type RecordSyncMessage = z.infer<typeof RecordSyncMessageSchema>;
