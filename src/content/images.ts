import { t } from '../i18n';
import type { Collection } from './collections';
import type { Discovery } from './discoveries';

/**
 * Museum images are original illustrations rendered at build time by scripts/generate-images.mjs
 * into public/images (WebP, two widths each). Paths are relative so the static build works from any base path.
 */
export interface MuseumImage {
  src: string;
  srcSet: string;
  /** Largest variant, for fullscreen viewing. */
  full: string;
  width: number;
  height: number;
  alt: string;
  credit: string;
  license: string;
}

const make = (path: string, small: number, large: number, height: number, alt: string): MuseumImage => ({
  src: `images/${path}-${small}.webp`,
  srcSet: `images/${path}-${small}.webp ${small}w, images/${path}-${large}.webp ${large}w`,
  full: `images/${path}-${large}.webp`,
  width: large,
  height,
  alt,
  credit: t.images.credit,
  license: t.images.license,
});

export const discoveryImage = (d: Pick<Discovery, 'id' | 'title'>) => make(`discoveries/${d.id}`, 600, 1200, 800, t.images.discovery(d.title));
export const collectionCover = (c: Pick<Collection, 'slug' | 'title'>) => make(`covers/${c.slug}`, 800, 1600, 900, t.images.cover(c.title));
export const collectionGallery = (c: Pick<Collection, 'slug' | 'title'>) =>
  [1, 2, 3].map((n) => make(`gallery/${c.slug}-${n}`, 600, 1200, 800, t.images.gallery(c.title, n)));
