import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { DISCOVERIES, type Discovery, type Era } from '../content/discoveries';
import { ROOMS, roomById, type RoomId } from '../content/rooms';
import { t } from '../i18n';
import { hashQuery, href } from '../lib/router';
import { discoveryImage } from '../content/images';
import { Picture } from './Picture';
import { EraTag } from './primitives';

const FIRST = 2006;
const LAST = 2046;
const NOW = 2026;
const YEARS = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i);
const DECADES = [2006, 2010, 2020, 2030, 2040];

/**
 * "Le seuil" — the museum's signature timeline. 2026 is a luminous threshold:
 * amber solid marks on the documented side, cyan dashed marks on the imagined side.
 */
export interface TimelineGroup { slug: string; title: string; discoveries: string[] }

export function Timeline({ withFilters = false, initialYear = 2026, collections = [] }: { withFilters?: boolean; initialYear?: number; collections?: TimelineGroup[] }) {
  const [room, setRoom] = useState<RoomId | 'all'>('all');
  const [collection, setCollection] = useState(() => collections.find((c) => c.slug === hashQuery().get('collection'))?.slug ?? 'all');
  const [era, setEra] = useState<Era | 'all'>('all');
  const filtered = useMemo(
    () => {
      const inCollection = collections.find((c) => c.slug === collection)?.discoveries;
      return DISCOVERIES.filter((d) => (room === 'all' || d.room === room) && (era === 'all' || d.era === era) && (!inCollection || inCollection.includes(d.id)));
    },
    [room, era, collection, collections],
  );
  const byYear = useMemo(() => {
    const map = new Map<number, Discovery[]>();
    for (const d of filtered) map.set(d.year, [...(map.get(d.year) ?? []), d]);
    return map;
  }, [filtered]);
  const activeYears = YEARS.filter((y) => byYear.has(y));
  const nearest = (y: number) => activeYears.reduce<number | undefined>((best, c) => (best === undefined || Math.abs(c - y) < Math.abs(best - y) ? c : best), undefined);
  const [selectedRaw, setSelected] = useState<number>(initialYear);
  const selected = byYear.has(selectedRaw) ? selectedRaw : nearest(selectedRaw);
  const buttons = useRef(new Map<number, HTMLButtonElement>());

  const focusYear = (y: number | undefined) => {
    if (y === undefined) return;
    setSelected(y);
    const el = buttons.current.get(y);
    el?.focus();
    el?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  };

  const onKey = (e: KeyboardEvent) => {
    if (selected === undefined) return;
    const i = activeYears.indexOf(selected);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: activeYears.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    focusYear(activeYears[Math.max(0, Math.min(activeYears.length - 1, next))]);
  };

  const items = selected !== undefined ? byYear.get(selected) ?? [] : [];

  return (
    <div>
      {withFilters && (
        <div className="mb-8 flex flex-wrap items-end gap-x-8 gap-y-4">
          <div className="w-60">
            <label htmlFor="tl-room" className="label mb-1.5">{t.timeline.filterCategory}</label>
            <select id="tl-room" value={room} onChange={(e) => setRoom(e.target.value as RoomId | 'all')}>
              <option value="all">{t.timeline.allRooms}</option>
              {ROOMS.map((r) => <option key={r.id} value={r.id}>{r.number}. {r.title}</option>)}
            </select>
          </div>
          {collections.length > 0 && (
            <div className="w-64">
              <label htmlFor="tl-collection" className="label mb-1.5">{t.timeline.filterCollection}</label>
              <select id="tl-collection" value={collection} onChange={(e) => setCollection(e.target.value)}>
                <option value="all">{t.timeline.allCollections}</option>
                {collections.map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}
              </select>
            </div>
          )}
          <fieldset>
            <legend className="label mb-1.5">{t.timeline.filterEra}</legend>
            <div className="flex gap-2">
              {(['all', 'reel', 'futur'] as const).map((v) => (
                <button key={v} type="button" aria-pressed={era === v} onClick={() => setEra(v)}
                  className={`btn !min-h-10 !py-1.5 !text-base ${era === v ? (v === 'futur' ? 'btn-future !bg-cyan !text-night' : 'btn-primary') : v === 'futur' ? 'btn-future' : 'btn-ghost'}`}>
                  {v === 'all' ? t.era.all : t.era[v]}
                </button>
              ))}
            </div>
          </fieldset>
          <nav aria-label={t.timeline.decades} className="flex flex-wrap gap-2">
            {DECADES.map((d) => {
              const target = activeYears.find((y) => y >= d && y < (d === 2006 ? 2010 : d + 10));
              return (
                <button key={d} type="button" className="btn btn-ghost !min-h-10 !py-1.5 !text-base" disabled={target === undefined} onClick={() => focusYear(target)}>
                  {t.timeline.decadeLabel(d)}
                </button>
              );
            })}
          </nav>
          <p className="text-mist" aria-live="polite">{t.timeline.count(filtered.length)}</p>
        </div>
      )}

      <div className="relative overflow-x-auto pb-2 [scrollbar-color:var(--color-line)_transparent]">
        <div role="toolbar" aria-label={t.timeline.title} aria-orientation="horizontal" onKeyDown={onKey}
          className="relative grid min-w-[56rem] items-end" style={{ gridTemplateColumns: `repeat(${YEARS.length}, minmax(0, 1fr))` }}>
          {/* the threshold */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-ivory shadow-[0_0_18px_4px_rgb(242_235_221/0.35)]"
            style={{ left: `${((NOW - FIRST + 0.5) / YEARS.length) * 100}%` }} />
          {YEARS.map((y) => {
            const list = byYear.get(y) ?? [];
            const future = y > NOW;
            const isSel = y === selected;
            const tick = (
              <>
                <span aria-hidden="true" className="flex h-24 flex-col-reverse items-center gap-1 pb-2">
                  {list.map((d) => (
                    <span key={d.id} className={`block h-2.5 w-2.5 rounded-full ${d.era === 'reel' ? 'bg-amber' : 'border border-dashed border-cyan'}`} />
                  ))}
                </span>
                <span aria-hidden="true" className={`block h-4 w-px mx-auto ${future ? 'border-l border-dashed border-cyan/60' : 'bg-amber/70'} ${y % 10 === 0 || y === FIRST ? 'h-7' : ''}`} />
                <span aria-hidden="true" className={`block font-display text-sm tabular-nums ${y % 10 === 0 || y === FIRST || y === LAST || y === NOW ? 'text-ivory' : 'text-transparent'} ${isSel ? '!text-ivory' : ''}`}>
                  {y}
                </span>
              </>
            );
            return list.length ? (
              <button key={y} type="button" ref={(el) => { if (el) buttons.current.set(y, el); else buttons.current.delete(y); }}
                tabIndex={isSel ? 0 : -1} aria-pressed={isSel} aria-label={t.timeline.yearLabel(y, list.length)}
                onClick={() => setSelected(y)}
                className={`group relative rounded-sm px-0.5 text-center transition-colors ${isSel ? (future ? 'bg-cyan/15' : 'bg-amber/15') : 'hover:bg-hall'}`}>
                {tick}
              </button>
            ) : (
              <div key={y} className="text-center">{tick}</div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex justify-between font-display text-sm text-mist">
        <span>2006, {t.era.reel.toLowerCase()}</span>
        <span className="text-ivory">2026, {t.timeline.threshold.toLowerCase()}</span>
        <span>2046, {t.era.futur.toLowerCase()}</span>
      </div>

      <div className="mt-8 min-h-48" aria-live="polite">
        {items.length === 0 ? (
          <p className="text-mist">{t.timeline.empty}</p>
        ) : (
          <div key={selected} className="fm-fade">
              <h3 className="font-display text-step-3 tabular-nums">{selected}</h3>
              <ul className="mt-4 grid gap-6 md:grid-cols-2">
                {items.map((d) => (
                  <li key={d.id} className={`grid grid-cols-[6rem_1fr] gap-4 border-s-2 ps-5 sm:grid-cols-[9rem_1fr] ${d.era === 'reel' ? 'border-amber' : 'border-dashed border-cyan'}`}>
                    <Picture image={discoveryImage(d)} era={d.era} sizes="9rem" className="aspect-[3/2] w-full rounded-sm border border-line" />
                    <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <EraTag era={d.era} />
                      <span className="text-sm text-mist">{t.common.room} {roomById(d.room)?.number}, {roomById(d.room)?.title}</span>
                    </div>
                    <a href={href(`/decouvertes/${d.id}`)} className="mt-2 block font-display text-step-2 hover:text-amber">{d.title}</a>
                    <p className="mt-2 text-mist">{d.summary}</p>
                    </div>
                  </li>
                ))}
              </ul>
          </div>
        )}
      </div>
    </div>
  );
}
