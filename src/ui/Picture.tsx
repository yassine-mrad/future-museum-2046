import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { Era } from '../content/discoveries';
import type { MuseumImage } from '../content/images';
import { t } from '../i18n';

/**
 * Responsive, lazily loaded museum image. If the file can't load (offline before it was ever cached,
 * or a missing asset) a styled placeholder keeps the layout and says why.
 */
export function Picture({ image, sizes, era = 'reel', eager = false, className = '' }: {
  image: Pick<MuseumImage, 'src' | 'srcSet' | 'width' | 'height' | 'alt'>;
  sizes: string;
  era?: Era;
  eager?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div role="img" aria-label={image.alt} style={{ aspectRatio: `${image.width} / ${image.height}` }}
        className={`flex flex-col items-center justify-center gap-2 bg-vault text-sm text-mist ${era === 'reel' ? 'border border-amber/40' : 'border border-dashed border-cyan/50'} ${className}`}>
        <ImageOff aria-hidden="true" className="h-6 w-6" />
        <span aria-hidden="true">{t.images.unavailable}</span>
      </div>
    );
  }
  return (
    <img src={image.src} srcSet={image.srcSet} sizes={sizes} width={image.width} height={image.height} alt={image.alt}
      loading={eager ? 'eager' : 'lazy'} decoding="async" fetchPriority={eager ? 'high' : undefined}
      onError={() => setFailed(true)} className={`bg-vault object-cover ${className}`} />
  );
}
