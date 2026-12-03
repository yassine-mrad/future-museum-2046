/** Removes control characters (except newlines/tabs), normalizes Unicode and trims. Rendering stays text-only. */
export function cleanText(input: string, max: number): string {
  return input
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g, '')
    .trim()
    .slice(0, max);
}

/** Accepts only absolute https URLs; returns undefined otherwise (no javascript:, data:, http:). */
export function safeHttpsUrl(input: string | undefined): string | undefined {
  if (!input) return undefined;
  try {
    const u = new URL(input.trim());
    return u.protocol === 'https:' ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Minimal edit (common prefix/suffix) that turns `prev` into `next`, so Y.Text merges character ranges. */
export function textDiff(prev: string, next: string): { index: number; remove: number; insert: string } | null {
  if (prev === next) return null;
  let start = 0;
  const maxStart = Math.min(prev.length, next.length);
  while (start < maxStart && prev[start] === next[start]) start++;
  let endPrev = prev.length;
  let endNext = next.length;
  while (endPrev > start && endNext > start && prev[endPrev - 1] === next[endNext - 1]) {
    endPrev--;
    endNext--;
  }
  return { index: start, remove: endPrev - start, insert: next.slice(start, endNext) };
}

const ADJECTIVES = ['Orion', 'Lyra', 'Véga', 'Atlas', 'Nova', 'Céleste', 'Aurore', 'Zénith', 'Comète', 'Halley', 'Sirius', 'Andromède'];
const NOUNS = ['voyageuse', 'voyageur', 'curieuse', 'curieux', 'pionnière', 'pionnier', 'veilleuse', 'veilleur'];

export function randomPseudonym(): string {
  const a = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const n = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${a} ${n} ${Math.floor(10 + Math.random() * 90)}`;
}

export function relativeTime(at: number, now = Date.now()): string {
  const s = Math.round((now - at) / 1000);
  if (s < 45) return 'à l’instant';
  const m = Math.round(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return `il y a ${d} j`;
}
