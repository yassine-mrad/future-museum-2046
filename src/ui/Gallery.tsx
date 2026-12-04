import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { t } from '../i18n';

export interface GalleryItem {
  /** Small file for the grid. */
  thumb: string;
  /** File shown fullscreen (may equal thumb, e.g. a visitor data URL). */
  full: string;
  alt: string;
  caption: string;
  credit?: string;
}

/**
 * Thumbnail grid + fullscreen viewer on a native <dialog> (focus trap, Escape and focus return come
 * from the platform). Arrow keys browse; the image fades in on change unless reduced motion is set.
 */
export function Gallery({ items, label }: { items: GalleryItem[]; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const current = items[index];

  const open = (i: number) => {
    setIndex(i);
    dialog.current?.showModal();
  };
  const step = (delta: number) => setIndex((i) => (i + delta + items.length) % items.length);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    d.addEventListener('keydown', onKey);
    return () => d.removeEventListener('keydown', onKey);
  });

  if (!items.length) return null;
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label={label} data-testid="gallery">
        {items.map((item, i) => (
          <li key={item.thumb + i}>
            <button type="button" onClick={() => open(i)} aria-label={t.images.open(item.caption)}
              className="group block w-full overflow-hidden rounded-sm border border-line focus-visible:border-cyan">
              <img src={item.thumb} alt="" loading="lazy" decoding="async" width={600} height={400}
                className="aspect-[3/2] w-full bg-vault object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} aria-label={label} onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-0 h-full max-h-none w-full max-w-none bg-night/95 p-0 text-ivory backdrop:bg-night/80">
        {current && (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-4 p-4">
              <p className="text-sm text-mist" aria-live="polite">{t.images.position(index + 1, items.length)}</p>
              <button type="button" className="btn btn-ghost !px-2.5" onClick={() => dialog.current?.close()} aria-label={t.images.close} autoFocus>
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <figure className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-4 pb-6">
              <img key={current.full} src={current.full} alt={current.alt}
                className="fm-fade min-h-0 max-w-full flex-1 object-contain" />
              <figcaption className="max-w-3xl text-center">
                <span className="block font-display text-step-1">{current.caption}</span>
                {current.credit && <span className="block text-sm text-mist">{current.credit}</span>}
              </figcaption>
            </figure>
            {items.length > 1 && (
              <div className="flex justify-center gap-3 pb-6">
                <button type="button" className="btn btn-ghost" onClick={() => step(-1)}><ChevronLeft aria-hidden="true" className="h-5 w-5" />{t.images.previous}</button>
                <button type="button" className="btn btn-ghost" onClick={() => step(1)}>{t.images.next}<ChevronRight aria-hidden="true" className="h-5 w-5" /></button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
