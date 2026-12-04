import { useRuntime } from '../app/context';
import { collectionBySlug, collectionDiscoveries, collectionsWithDiscovery, relatedCollections } from '../content/collections';
import { roomById } from '../content/rooms';
import { t } from '../i18n';
import { href, navigate } from '../lib/router';
import { collectionCover, collectionGallery, discoveryImage } from '../content/images';
import { Gallery } from '../ui/Gallery';
import { Picture } from '../ui/Picture';
import { EraTag, SourceLink } from '../ui/primitives';
import { VoteButton } from '../ui/VoteButton';
import { useExhibitions } from './ExhibitionsPage';

export default function CollectionPage({ slug }: { slug: string }) {
  const rt = useRuntime();
  const exhibitions = useExhibitions();
  const c = collectionBySlug(slug);
  if (!c) {
    return (
      <div className="wrap py-24">
        <h1 className="text-step-4">{t.collections.notFound}</h1>
        <a className="btn btn-ghost mt-8" href={href('/collections')}>{t.nav.collections}</a>
      </div>
    );
  }
  const cover = collectionCover(c);
  const ds = collectionDiscoveries(c);
  const reel = ds.filter((d) => d.era === 'reel').length;
  const firstFuture = ds.findIndex((d) => d.era === 'futur');
  const copies = exhibitions.filter((e) => e.basedOn === c.id);

  const copy = () => {
    const id = rt.exhibitions.create(
      { title: t.collections.copyTitle(c.title), description: c.description.join('\n\n'), theme: c.theme, basedOn: c.id, discoveryIds: ds.map((d) => d.id) },
      rt.person(),
    );
    navigate(`/expositions/${id}`);
  };

  return (
    <article>
      <header className="relative isolate overflow-hidden border-b border-line">
        <Picture image={cover} sizes="100vw" eager className="absolute inset-0 -z-10 h-full w-full" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/30" />
        <div className="wrap relative py-16 md:py-28">
          <nav aria-label={t.common.breadcrumb} className="text-sm text-mist">
            <a href={href('/collections')} className="hover:text-ivory">{t.nav.collections}</a>
          </nav>
          <h1 className="mt-4 max-w-[18ch] text-step-4">{c.title}</h1>
          <p className="mt-4 font-display text-step-2 text-amber">{c.tagline}</p>
          <div className="measure mt-6 space-y-4 text-step-1 text-mist">{c.description.map((p) => <p key={p}>{p}</p>)}</div>
          <p className="mt-6 text-sm text-mist">{t.collections.count(ds.length)}, {t.collections.split(reel, ds.length - reel)}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" className="btn btn-future" onClick={copy}>{t.collections.copy}</button>
            <a className="btn btn-ghost" href={href(`/frise?collection=${c.slug}`)}>{t.collections.onTimeline}</a>
          </div>
          <p className="measure mt-4 text-sm text-mist">{t.collections.immutable}</p>
          <p className="mt-8 text-xs text-mist">{cover.credit}, {cover.license}</p>
        </div>
      </header>

      <section className="wrap py-14" aria-labelledby="col-timeline">
        <h2 id="col-timeline" className="text-step-3">{t.collections.timeline}</h2>
        <ol className="relative mt-10 border-s border-line ps-8">
          {ds.map((d, i) => {
            const others = collectionsWithDiscovery(d.id).filter((o) => o.id !== c.id);
            return (
              <li key={d.id} className="relative pb-14">
                {i === firstFuture && (
                  <p aria-hidden="true" className="-ms-8 mb-8 flex items-center gap-3 font-display text-ivory">
                    <span className="h-px w-6 bg-ivory shadow-[0_0_12px_2px_rgb(242_235_221/0.4)]" />2026
                  </p>
                )}
                <span aria-hidden="true" className={`absolute -start-[2.4rem] top-2.5 h-3 w-3 rounded-full ${d.era === 'reel' ? 'bg-amber' : 'border border-dashed border-cyan bg-night'}`} />
                <div className="grid gap-6 md:grid-cols-[minmax(0,20rem)_1fr]">
                <a href={href(`/decouvertes/${d.id}`)} tabIndex={-1} aria-hidden="true" className="block overflow-hidden rounded-sm border border-line">
                  <Picture image={discoveryImage(d)} era={d.era} sizes="(min-width: 768px) 20rem, 100vw" className="aspect-[3/2] w-full transition-transform duration-300 hover:scale-[1.03]" />
                </a>
                <div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-display text-step-2 tabular-nums">{d.year}</span>
                  <EraTag era={d.era} />
                  <span className="text-sm text-mist">{roomById(d.room)?.title}</span>
                </div>
                <h3 className="mt-2 text-step-2"><a href={href(`/decouvertes/${d.id}`)} className="hover:text-amber">{d.title}</a></h3>
                <p className="measure mt-2 text-mist">{d.detail}</p>
                <p className="measure mt-3 text-sm"><span className="text-mist">{t.common.impact} : </span>{d.impact}</p>
                <div className="mt-3"><SourceLink source={d.source} /></div>
                {others.length > 0 && (
                  <p className="mt-2 text-sm text-mist">
                    {t.collections.alsoIn} :{' '}
                    {others.map((o, k) => <span key={o.id}>{k > 0 && ', '}<a className="underline hover:text-ivory" href={href(`/collections/${o.slug}`)}>{o.title}</a></span>)}
                  </p>
                )}
                <div className="mt-4"><VoteButton discoveryId={d.id} title={d.title} /></div>
                </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="wrap pb-14" aria-labelledby="col-gallery">
        <h2 id="col-gallery" className="text-step-3">{t.images.galleryTitle}</h2>
        <div className="mt-6">
          <Gallery label={`${t.images.galleryTitle} : ${c.title}`} items={[
            ...collectionGallery(c).map((img, n) => ({ thumb: img.src, full: img.full, alt: img.alt, caption: t.images.gallery(c.title, n + 1), credit: `${img.credit}, ${img.license}` })),
            ...ds.map((d) => { const img = discoveryImage(d); return { thumb: img.src, full: img.full, alt: img.alt, caption: `${d.year}, ${d.title}`, credit: `${img.credit}, ${img.license}` }; }),
          ]} />
        </div>
      </section>

      <div className="wrap grid gap-14 md:grid-cols-2">
        <section aria-labelledby="col-questions">
          <h2 id="col-questions" className="text-step-2">{t.collections.questions}</h2>
          <ul className="mt-4 space-y-3">
            {c.questions.map((q) => <li key={q} className="border-s-2 border-amber ps-4">{q}</li>)}
          </ul>
        </section>
        <div className="space-y-12">
          <section aria-labelledby="col-copies">
            <h2 id="col-copies" className="text-step-2">{t.collections.copies}</h2>
            {copies.length === 0 ? <p className="mt-3 text-mist">{t.collections.noCopies}</p> : (
              <ul className="mt-3 space-y-2" data-testid="collection-copies">
                {copies.map((e) => <li key={e.id}><a className="underline hover:text-amber" href={href(`/expositions/${e.id}`)}>{e.title}</a> <span className="text-sm text-mist">({e.contributors.length} {t.exhibitions.contributors.toLowerCase()})</span></li>)}
              </ul>
            )}
          </section>
          <section aria-labelledby="col-related">
            <h2 id="col-related" className="text-step-2">{t.collections.related}</h2>
            <ul className="mt-3 space-y-2">
              {relatedCollections(c).map((o) => <li key={o.id}><a className="font-display text-lg hover:text-amber" href={href(`/collections/${o.slug}`)}>{o.title}</a></li>)}
            </ul>
          </section>
        </div>
      </div>
    </article>
  );
}
