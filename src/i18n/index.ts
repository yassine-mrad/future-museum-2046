import { fr, type Dictionary } from './fr';

/** Locale registry: add other dictionaries typed `Dictionary` (e.g. `en`, `ar` with dir "rtl"). Components only use `t`. */
const dictionaries: Record<string, Dictionary> = { fr };

export const t: Dictionary = dictionaries[document.documentElement.lang] ?? fr;

export function applyLocaleToDocument(d: Dictionary = t) {
  document.documentElement.lang = d.meta.lang;
  document.documentElement.dir = d.meta.dir;
}
