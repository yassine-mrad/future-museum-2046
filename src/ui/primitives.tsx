import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Era } from '../content/discoveries';
import type { Room } from '../content/rooms';
import { t } from '../i18n';

export function EraTag({ era, long = false }: { era: Era; long?: boolean }) {
  return (
    <span className={`${era === 'reel' ? 'tag-reel' : 'tag-futur'} inline-flex items-center rounded-sm px-2 py-0.5 font-display text-sm font-semibold tracking-wide`}>
      {long ? (era === 'reel' ? t.era.reelLong : t.era.futurLong) : t.era[era]}
    </span>
  );
}

export function PageHeader({ title, intro, children }: { title: string; intro?: string; children?: ReactNode }) {
  return (
    <header className="wrap pt-12 pb-8 md:pt-20">
      <h1 className="text-[length:var(--text-step-4)] text-ivory">{title}</h1>
      {intro && <p className="measure mt-5 text-step-1 text-mist">{intro}</p>}
      {children}
    </header>
  );
}

/** Generative line art per room: weightless SVG, no image download. Decorative only. */
export function RoomMotif({ room, className = '' }: { room: Pick<Room, 'motif' | 'number'>; className?: string }) {
  const lines: ReactNode[] = [];
  const s = room.number;
  switch (room.motif) {
    case 'waves':
      for (let i = 0; i < 9; i++) lines.push(<path key={i} d={`M0 ${30 + i * 14} C 60 ${16 + i * 14}, 140 ${44 + i * 14}, 200 ${30 + i * 14}`} />);
      break;
    case 'helix':
      for (let i = 0; i < 14; i++) {
        const y = 14 + i * 12;
        const x = 100 + Math.sin(i * 0.7) * 60;
        lines.push(<line key={i} x1={200 - x} y1={y} x2={x} y2={y} />);
      }
      break;
    case 'lattice':
      for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) lines.push(<circle key={`${i}-${j}`} cx={20 + i * 27} cy={30 + j * 32} r={2 + ((i * j + s) % 3)} />);
      for (let i = 0; i < 6; i++) lines.push(<line key={`l${i}`} x1={20 + i * 27} y1={30} x2={47 + i * 27} y2={158} />);
      break;
    case 'orbit':
      for (let i = 1; i < 6; i++) lines.push(<ellipse key={i} cx={100} cy={96} rx={i * 18} ry={i * 9} transform={`rotate(${-18 + i * 4} 100 96)`} />);
      lines.push(<circle key="c" cx={100} cy={96} r={7} />);
      break;
    case 'grid':
      for (let i = 0; i < 8; i++) lines.push(<line key={`v${i}`} x1={14 + i * 25} y1={10} x2={14 + i * 25} y2={182} />);
      for (let i = 0; i < 7; i++) lines.push(<line key={`h${i}`} x1={8} y1={16 + i * 27} x2={192} y2={16 + i * 27} />);
      lines.push(<rect key="r" x={64} y={70} width={50} height={54} />);
      break;
    case 'strokes':
      for (let i = 0; i < 11; i++) lines.push(<path key={i} d={`M${10 + i * 17} 180 Q ${30 + i * 15} ${90 - (i % 3) * 20}, ${4 + i * 18} 12`} />);
      break;
  }
  return (
    <svg viewBox="0 0 200 192" aria-hidden="true" focusable="false" className={className} fill="none" stroke="currentColor" strokeWidth="1">
      {lines}
    </svg>
  );
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);

export function Field({ label, help, children, id }: { label: string; help?: string; children: ReactNode; id: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {help && <p id={`${id}-help`} className="text-sm text-mist">{help}</p>}
    </div>
  );
}

export function SourceLink({ source }: { source?: { label: string; url: string } }) {
  if (!source) return null;
  return (
    <p className="text-sm text-mist">
      {t.common.source} :{' '}
      <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline decoration-amber/60 hover:text-ivory">
        {source.label}
      </a>
    </p>
  );
}

/** True while `at` is within the last `ms` milliseconds; flips back with one timer, no polling. */
export function useRecent(at: number | undefined, ms: number): boolean {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!at) return;
    const left = at + ms - Date.now();
    if (left <= 0) return;
    const id = setTimeout(() => setNow(Date.now()), left + 50);
    return () => clearTimeout(id);
  }, [at, ms]);
  return !!at && at + ms > now;
}

export function LiveMark({ at, children }: { at?: number; children: ReactNode }) {
  return useRecent(at, 10_000) ? <>{children}</> : null;
}
