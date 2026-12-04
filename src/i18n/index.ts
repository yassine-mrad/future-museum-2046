import { fr, type Dictionary } from './fr';

/** Locale registry. Add `en: () => import('./en')` style entries here; components only use `t`. */
const dictionaries: Record<string, Dictionary> = { fr };

export const t: Dictionary = dictionaries[document.documentElement.lang] ?? fr;

export function applyLocaleToDocument(d: Dictionary = t) {
  document.documentElement.lang = d.meta.lang;
  document.documentElement.dir = d.meta.dir;
}
