import { discoveriesOfRoom } from '../content/discoveries';
import { ROOMS, roomById } from '../content/rooms';
import { t } from '../i18n';
import { href } from '../lib/router';
import { discoveryImage } from '../content/images';
import { Picture } from '../ui/Picture';
import { EraTag, RoomMotif } from '../ui/primitives';

export default function RoomPage({ id }: { id: string }) {
  const room = roomById(id);
  if (!room) {
    return (
      <div className="wrap py-24">
        <h1 className="text-step-4">{t.common.notFound}</h1>
        <a className="btn btn-ghost mt-8" href={href('/')}>{t.common.notFoundLink}</a>
      </div>
    );
  }
  const list = discoveriesOfRoom(room.id);
  const next = ROOMS[room.number % ROOMS.length]!;
  const firstFuture = list.findIndex((d) => d.era === 'futur');

  return (
    <article>
      <header className="relative overflow-hidden border-b border-line">
        <RoomMotif room={room} className="pointer-events-none absolute -end-10 -top-6 h-[28rem] w-[28rem] text-amber/15 md:end-10" />
        <div className="wrap relative py-14 md:py-24">
          <p className="font-display text-step-1 text-mist">{t.common.room} {room.number}</p>
          <h1 className="mt-2 text-step-4">{room.title}</h1>
          <p className="mt-4 font-display text-step-2 text-amber">{room.tagline}</p>
          <p className="measure mt-6 text-step-1 text-mist">{room.intro}</p>
          <h2 className="sr-only">{t.room.themes}</h2>
          <ul className="mt-8 flex flex-wrap gap-2" aria-label={t.room.themes}>
            {room.themes.map((th) => <li key={th} className="rounded-sm border border-line px-3 py-1 text-sm text-mist">{th}</li>)}
          </ul>
        </div>
      </header>

      <section className="wrap py-14" aria-labelledby="room-discoveries">
        <h2 id="room-discoveries" className="text-step-3">{t.room.discoveries}</h2>
        <ol className="relative mt-10 border-s border-line ps-8">
          {list.map((d, i) => (
            <li key={d.id} className="relative pb-14">
              {i === firstFuture && (
                <p aria-hidden="true" className="-ms-8 mb-8 flex items-center gap-3 font-display text-ivory">
                  <span className="h-px w-6 bg-ivory shadow-[0_0_12px_2px_rgb(242_235_221/0.4)]" />2026
                </p>
              )}
              <span aria-hidden="true" className={`absolute -start-[2.4rem] top-2.5 h-3 w-3 rounded-full ${d.era === 'reel' ? 'bg-amber' : 'border border-dashed border-cyan bg-night'}`} />
              <div className="grid gap-6 md:grid-cols-[minmax(0,16rem)_1fr]">
              <a href={href(`/decouvertes/${d.id}`)} tabIndex={-1} aria-hidden="true" className="block overflow-hidden rounded-sm border border-line">
                <Picture image={discoveryImage(d)} era={d.era} sizes="(min-width: 768px) 16rem, 100vw" className="aspect-[3/2] w-full" />
              </a>
              <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-display text-step-2 tabular-nums">{d.year}</span>
                <EraTag era={d.era} />
              </div>
              <h3 className="mt-2 text-step-2">
                <a href={href(`/decouvertes/${d.id}`)} className="hover:text-amber">{d.title}</a>
              </h3>
              <p className="measure mt-2 text-mist">{d.summary}</p>
              <p className="measure mt-3 text-sm"><span className="text-mist">{t.common.impact} : </span>{d.impact}</p>
              </div>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href={href(`/expositions?salle=${room.id}`)} className="btn btn-future">{t.room.contribute}</a>
          <a href={href(`/salles/${next.id}`)} className="btn btn-ghost">{t.room.next} : {next.title}</a>
        </div>
      </section>
    </article>
  );
}
