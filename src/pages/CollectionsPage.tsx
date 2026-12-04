import { useState } from 'react';
import { COLLECTIONS, collectionDiscoveries } from '../content/collections';
import { ROOMS, roomById, type RoomId } from '../content/rooms';
import { t } from '../i18n';
import { hashQuery, href } from '../lib/router';
import { collectionCover } from '../content/images';
import { Picture } from '../ui/Picture';
import { PageHeader } from '../ui/primitives';

export default function CollectionsPage() {
  const initial = hashQuery().get('theme');
  const [theme, setTheme] = useState<RoomId | 'all'>(ROOMS.some((r) => r.id === initial) ? (initial as RoomId) : 'all');
  const list = COLLECTIONS.filter((c) => theme === 'all' || c.theme === theme);

  return (
    <>
      <PageHeader title={t.collections.title} intro={t.collections.intro} />
      <div className="wrap">
        <fieldset>
          <legend className="label mb-2">{t.collections.filter}</legend>
          <div className="flex flex-wrap gap-2">
            {(['all', ...ROOMS.map((r) => r.id)] as const).map((id) => (
              <button key={id} type="button" aria-pressed={theme === id} onClick={() => setTheme(id)}
                className={`btn !min-h-10 !py-1.5 !text-base ${theme === id ? 'btn-primary' : 'btn-ghost'}`}>
                {id === 'all' ? t.collections.all : roomById(id)!.title}
              </button>
            ))}
          </div>
        </fieldset>

        <ul className="mt-10 divide-y divide-line border-y border-line" data-testid="collection-list">
          {list.map((c) => {
            const ds = collectionDiscoveries(c);
            const reel = ds.filter((d) => d.era === 'reel').length;
            const room = roomById(c.theme)!;
            return (
              <li key={c.id} className="group relative grid gap-6 py-8 md:grid-cols-[16rem_1fr_auto] md:items-center">
                <a href={href(`/collections/${c.slug}`)} tabIndex={-1} aria-hidden="true" className="block overflow-hidden rounded-sm border border-line">
                  <Picture image={collectionCover(c)} sizes="(min-width: 768px) 16rem, 100vw" className="aspect-video w-full transition-transform duration-300 group-hover:scale-[1.03]" />
                </a>
                <div className="min-w-0">
                  <p className="text-sm text-mist">{room.title}, {ds[0]!.year}–{ds.at(-1)!.year}</p>
                  <h2 className="mt-1 text-step-3">
                    <a href={href(`/collections/${c.slug}`)} className="hover:text-amber">{c.title}</a>
                  </h2>
                  <p className="measure mt-2 text-step-1 text-mist">{c.tagline}</p>
                </div>
                <p className="text-sm text-mist md:text-end">
                  {t.collections.count(ds.length)}<br />{t.collections.split(reel, ds.length - reel)}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
