import { useRuntime } from '../app/context';
import { COLLECTIONS } from '../content/collections';
import { collectionCover } from '../content/images';
import { Picture } from '../ui/Picture';
import { discoveryById } from '../content/discoveries';
import { ROOMS } from '../content/rooms';
import { t } from '../i18n';
import { href } from '../lib/router';
import { useStore } from '../lib/store';
import { relativeTime } from '../lib/text';
import { EraTag, RoomMotif } from '../ui/primitives';
import { Timeline } from '../ui/Timeline';

const FEATURED = ['crispr-cas9', 'trou-noir-image', 'traite-haute-mer', 'musee-2046'];
/** Floor-plan placement on a 12-column grid: rooms differ in size like real galleries. */
const PLAN = [
  'md:col-[1/6] md:row-[1/3]',
  'md:col-[6/13] md:row-[1/2]',
  'md:col-[6/10] md:row-[2/3]',
  'md:col-[10/13] md:row-[2/3]',
  'md:col-[1/8] md:row-[3/4]',
  'md:col-[8/13] md:row-[3/4]',
];

function Hero() {
  return (
    <section className="wrap pt-10 pb-16 md:pt-16" aria-labelledby="hero-title">
      <h1 id="hero-title">
        <span className="block font-display text-step-2 font-semibold text-mist">{t.brand.name.replace(' 2046', '')}</span>{' '}
        <span className="fm-rise mt-3 block font-display text-[length:var(--text-giant)] leading-[0.86] font-bold tracking-tight text-ivory">
          2046
        </span>
      </h1>
      {/* 2026 sits exactly halfway between 2006 and 2046: the visitor stands on the threshold. */}
      <div aria-hidden="true" className="relative mt-8 h-10">
        <div className="fm-draw absolute top-4 start-0 h-px w-1/2 origin-left bg-amber" />
        <div className="fm-draw fm-delay absolute top-4 start-1/2 w-1/2 origin-left border-t border-dashed border-cyan" />
        <span className="absolute top-0 start-1/2 h-9 w-px -translate-x-1/2 bg-ivory shadow-[0_0_16px_3px_rgb(242_235_221/0.45)]" />
        <span className="absolute top-6 start-0 font-display text-sm text-amber">2006</span>
        <span className="absolute top-6 start-1/2 ms-3 font-display text-sm text-ivory">2026</span>
        <span className="absolute top-6 end-0 font-display text-sm text-cyan">2046</span>
      </div>
      <div className="mt-10 grid gap-10 md:grid-cols-[3fr_2fr] md:items-end">
        <div className="measure space-y-4">
          <p className="font-display text-step-2 leading-tight text-ivory">{t.home.heroLead}</p>
          <p className="text-step-1 text-mist">{t.home.heroBody}</p>
          <p className="text-mist"><EraTag era="reel" /> <EraTag era="futur" /> <span className="ms-1">{t.home.heroHonesty}</span></p>
        </div>
        <div className="flex flex-wrap gap-3 md:justify-end">
          <a href={href('/frise')} className="btn btn-primary">{t.home.explore}</a>
          <a href={href('/expositions')} className="btn btn-future">{t.home.contribute}</a>
        </div>
      </div>
    </section>
  );
}

function FloorPlan() {
  return (
    <section className="wrap py-16" aria-labelledby="plan-title">
      <h2 id="plan-title" className="text-step-3">{t.home.roomsTitle}</h2>
      <p className="mt-2 text-mist">{t.home.roomsBody}</p>
      <ol className="mt-8 grid gap-px overflow-hidden rounded-md border border-line bg-line md:grid-cols-12 md:grid-rows-[repeat(3,minmax(12rem,auto))]">
        {ROOMS.map((r, i) => (
          <li key={r.id} className={`group relative bg-vault ${PLAN[i]}`}>
            <a href={href(`/salles/${r.id}`)} className="flex h-full flex-col justify-between gap-6 p-6 hover:bg-hall focus-visible:bg-hall">
              <RoomMotif room={r} className="pointer-events-none absolute end-4 top-4 h-28 w-28 text-amber/25 transition-colors group-hover:text-cyan/60" />
              <span className="font-display text-sm text-mist">{t.common.room} {r.number}</span>
              <span>
                <span className="block font-display text-step-2 text-ivory">{r.title}</span>
                <span className="mt-1 block text-mist">{r.tagline}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Collections() {
  return (
    <section className="wrap py-16" aria-labelledby="collections-title">
      <h2 id="collections-title" className="text-step-3">{t.home.collectionsTitle}</h2>
      <p className="mt-2 text-mist">{t.home.collectionsBody}</p>
      <ul className="mt-8 grid gap-x-10 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
        {COLLECTIONS.map((c) => (
          <li key={c.id} className="group">
            <a href={href(`/collections/${c.slug}`)} tabIndex={-1} aria-hidden="true" className="mb-3 block overflow-hidden rounded-sm border border-line">
              <Picture image={collectionCover(c)} sizes="(min-width: 1024px) 24rem, (min-width: 768px) 50vw, 100vw" className="aspect-video w-full transition-transform duration-300 group-hover:scale-[1.03]" />
            </a>
            <a href={href(`/collections/${c.slug}`)} className="font-display text-step-2 leading-tight hover:text-amber">{c.title}</a>
            <p className="mt-1 text-mist">{c.tagline}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Featured() {
  return (
    <section className="wrap py-16" aria-labelledby="featured-title">
      <h2 id="featured-title" className="text-step-3">{t.home.featuredTitle}</h2>
      <ul className="mt-8 grid gap-x-10 gap-y-10 md:grid-cols-2">
        {FEATURED.map((id) => {
          const d = discoveryById(id)!;
          return (
            <li key={id} className={`border-t pt-5 ${d.era === 'reel' ? 'border-amber' : 'border-dashed border-cyan'}`}>
              <div className="flex items-center gap-3">
                <span className="font-display text-step-2 tabular-nums">{d.year}</span>
                <EraTag era={d.era} />
              </div>
              <a href={href(`/decouvertes/${d.id}`)} className="mt-2 block font-display text-step-2 leading-tight hover:text-amber">{d.title}</a>
              <p className="mt-2 text-mist">{d.summary}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function LiveNow() {
  const rt = useRuntime();
  const visitors = Object.values(useStore(rt.presence.visitors));
  const conn = useStore(rt.connection.state);
  const records = useStore(rt.records.snapshot);
  const exhibitions = useStore({ get: rt.exhibitions.list, subscribe: rt.exhibitions.subscribe });
  const activity = [
    ...records.capsules.slice(0, 4).map((c) => ({ id: c.id, at: c.createdAt, text: `« ${c.message} »`, who: c.author.name, link: '/capsules' })),
    ...exhibitions.slice(0, 4).map((e) => ({ id: e.id, at: e.log.at(-1)?.at ?? e.createdAt, text: e.title, who: e.log.at(-1)?.by.name ?? e.createdBy.name, link: `/expositions/${e.id}` })),
  ].sort((a, b) => b.at - a.at).slice(0, 5);

  return (
    <section className="wrap grid gap-12 py-16 md:grid-cols-2" aria-label={t.home.liveTitle}>
      <div>
        <h2 className="text-step-3">{t.home.liveTitle}</h2>
        <p className="mt-2 text-mist">{conn.status === 'online' ? t.status.online(visitors.length) : t.status[conn.status === 'off' ? 'off' : conn.status]}</p>
        {visitors.length === 0 ? (
          <p className="mt-6 text-mist">{t.home.liveEmpty} <a className="underline hover:text-ivory" href={href('/reseau')}>{t.nav.network}</a></p>
        ) : (
          <ul className="mt-6 space-y-3">
            {visitors.map((v) => (
              <li key={v.peerId} className="flex items-baseline gap-3">
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: `hsl(${v.hue} 70% 65%)` }} />
                <span className="font-display text-lg">{v.name}</span>
                <span className="text-sm text-mist">{v.where.label}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h2 className="text-step-3">{t.home.activityTitle}</h2>
        {activity.length === 0 ? (
          <p className="mt-6 text-mist">{t.home.activityEmpty}</p>
        ) : (
          <ul className="mt-6 space-y-4">
            {activity.map((a) => (
              <li key={a.id}>
                <a href={href(a.link)} className="line-clamp-2 hover:text-amber">{a.text}</a>
                <p className="text-sm text-mist">{a.who}, {relativeTime(a.at)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function HomePage() {
  return (
    <>
      <Hero />
      <section className="wrap py-16" aria-labelledby="threshold-title">
        <h2 id="threshold-title" className="text-step-3">{t.home.thresholdTitle}</h2>
        <p className="measure mt-2 mb-10 text-mist">{t.home.thresholdBody}</p>
        <Timeline />
      </section>
      <FloorPlan />
      <Collections />
      <Featured />
      <LiveNow />
      <section className="wrap py-16" aria-labelledby="invite-title">
        <div className="border-y border-line py-12 md:grid md:grid-cols-[2fr_1fr] md:items-center md:gap-10">
          <div className="measure">
            <h2 id="invite-title" className="text-step-3">{t.home.inviteTitle}</h2>
            <p className="mt-4 text-step-1 text-mist">{t.home.inviteBody}</p>
          </div>
          <div className="mt-8 flex flex-wrap gap-3 md:mt-0 md:justify-end">
            <a href={href('/expositions')} className="btn btn-primary">{t.home.contribute}</a>
            <a href={href('/capsules')} className="btn btn-future">{t.nav.capsules}</a>
          </div>
        </div>
      </section>
    </>
  );
}
