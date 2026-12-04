import { Check, Vote as VoteIcon } from 'lucide-react';
import { useRuntime } from '../app/context';
import { collectionsWithDiscovery } from '../content/collections';
import { discoveriesOfRoom, discoveryById } from '../content/discoveries';
import { roomById } from '../content/rooms';
import { VotingRepository } from '../domain/records';
import { voteId } from '../domain/schemas';
import { t } from '../i18n';
import { href } from '../lib/router';
import { useStore } from '../lib/store';
import { discoveryImage } from '../content/images';
import { Picture } from '../ui/Picture';
import { EraTag, SourceLink } from '../ui/primitives';

export default function DiscoveryPage({ id }: { id: string }) {
  const rt = useRuntime();
  const { votes } = useStore(rt.records.snapshot);
  const user = useStore(rt.user);
  const d = discoveryById(id);
  if (!d) {
    return (
      <div className="wrap py-24">
        <h1 className="text-step-4">{t.common.notFound}</h1>
        <a className="btn btn-ghost mt-8" href={href('/frise')}>{t.nav.timeline}</a>
      </div>
    );
  }
  const room = roomById(d.room)!;
  const count = VotingRepository.tally(votes).get(d.id) ?? 0;
  const mine = votes.some((v) => v.id === voteId(d.id, user.userKey));
  const related = discoveriesOfRoom(d.room).filter((x) => x.id !== d.id).slice(0, 4);

  return (
    <article className="wrap py-12 md:py-20">
      <nav aria-label={t.common.breadcrumb} className="text-sm text-mist">
        <a href={href(`/salles/${room.id}`)} className="hover:text-ivory">{t.common.room} {room.number}, {room.title}</a>
      </nav>
      <figure className="mt-6">
        <Picture image={discoveryImage(d)} era={d.era} eager sizes="(min-width: 1280px) 76rem, 100vw" className="aspect-[21/9] w-full rounded-sm border border-line" />
        <figcaption className="mt-2 text-xs text-mist">{t.images.credit}, {t.images.license}</figcaption>
      </figure>
      <div className={`mt-10 border-s-4 ps-6 md:ps-10 ${d.era === 'reel' ? 'border-amber' : 'border-dashed border-cyan'}`}>
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-display text-step-4 leading-none tabular-nums">{d.year}</span>
          <EraTag era={d.era} long />
        </div>
        <h1 className="mt-4 max-w-[22ch] text-step-3">{d.title}</h1>
        {d.era === 'futur' && <p role="note" className="mt-4 inline-block border border-dashed border-cyan px-3 py-2 text-cyan">{t.discovery.fictionNotice}</p>}
        <p className="measure mt-6 font-display text-step-2 leading-snug">{d.summary}</p>
        <p className="measure mt-6 text-step-1 text-mist">{d.detail}</p>
        <section className="measure mt-8" aria-labelledby="impact">
          <h2 id="impact" className="label">{t.common.impact}</h2>
          <p className="mt-1 text-step-1">{d.impact}</p>
        </section>
        <div className="mt-6"><SourceLink source={d.source} /></div>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <button type="button" className={mine ? 'btn btn-ghost' : 'btn btn-primary'} disabled={mine}
            onClick={() => void rt.voting.vote(d.id, user.userKey)}>
            {mine ? <Check aria-hidden="true" className="h-5 w-5" /> : <VoteIcon aria-hidden="true" className="h-5 w-5" />}
            {mine ? t.discovery.voted : t.discovery.vote}
          </button>
          <span className="text-mist" aria-live="polite" data-testid="vote-count">{t.discovery.votes(count)}</span>
          <a href={href(`/expositions?ajouter=${d.id}`)} className="btn btn-future">{t.discovery.addToExhibition}</a>
        </div>
      </div>

      {collectionsWithDiscovery(d.id).length > 0 && (
        <section className="mt-16" aria-labelledby="in-collections">
          <h2 id="in-collections" className="text-step-2">{t.discovery.inCollections}</h2>
          <ul className="mt-4 flex flex-wrap gap-3">
            {collectionsWithDiscovery(d.id).map((c) => <li key={c.id}><a className="btn btn-ghost" href={href(`/collections/${c.slug}`)}>{c.title}</a></li>)}
          </ul>
        </section>
      )}

      <section className="mt-20" aria-labelledby="related">
        <h2 id="related" className="text-step-2">{t.discovery.related}</h2>
        <ul className="mt-6 grid gap-6 md:grid-cols-2">
          {related.map((r) => (
            <li key={r.id} className="flex gap-4">
              <span className={`font-display text-step-1 tabular-nums ${r.era === 'reel' ? 'text-amber' : 'text-cyan'}`}>{r.year}</span>
              <a href={href(`/decouvertes/${r.id}`)} className="hover:text-amber">{r.title}{r.era === 'futur' && <span className="sr-only"> ({t.era.futur})</span>}</a>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
