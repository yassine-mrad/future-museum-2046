import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useRuntime } from './app/context';
import { discoveryById } from './content/discoveries';
import { roomById } from './content/rooms';
import { t } from './i18n';
import { href, match, usePath } from './lib/router';
import { useStore } from './lib/store';
import { Layout } from './ui/Layout';
import { HomePage } from './pages/HomePage';

const TimelinePage = lazy(() => import('./pages/TimelinePage'));
const RoomPage = lazy(() => import('./pages/RoomPage'));
const DiscoveryPage = lazy(() => import('./pages/DiscoveryPage'));
const CollectionsPage = lazy(() => import('./pages/CollectionsPage'));
const CollectionPage = lazy(() => import('./pages/CollectionPage'));
const ExhibitionsPage = lazy(() => import('./pages/ExhibitionsPage'));
const ExhibitionPage = lazy(() => import('./pages/ExhibitionPage'));
const CapsulesPage = lazy(() => import('./pages/CapsulesPage'));
const VotesPage = lazy(() => import('./pages/VotesPage'));
const ToursPage = lazy(() => import('./pages/ToursPage'));
const NetworkPage = lazy(() => import('./pages/NetworkPage'));
const DataPage = lazy(() => import('./pages/DataPage'));

function route(path: string): { node: ReactNode; label: string } {
  let p: Record<string, string> | null;
  if (path === '/') return { node: <HomePage />, label: t.nav.home };
  if (path === '/frise') return { node: <TimelinePage />, label: t.nav.timeline };
  if ((p = match('/salles/:id', path))) return { node: <RoomPage id={p.id!} />, label: roomById(p.id!)?.title ?? t.nav.rooms };
  if ((p = match('/decouvertes/:id', path))) return { node: <DiscoveryPage id={p.id!} />, label: discoveryById(p.id!)?.title ?? '' };
  if (path === '/collections') return { node: <CollectionsPage />, label: t.nav.collections };
  if ((p = match('/collections/:slug', path))) return { node: <CollectionPage slug={p.slug!} />, label: t.nav.collections };
  if (path === '/expositions') return { node: <ExhibitionsPage />, label: t.nav.exhibitions };
  if ((p = match('/expositions/:id', path))) return { node: <ExhibitionPage id={p.id!} />, label: t.nav.exhibitions };
  if (path === '/capsules') return { node: <CapsulesPage />, label: t.nav.capsules };
  if (path === '/votes') return { node: <VotesPage />, label: t.nav.votes };
  if (path === '/visites') return { node: <ToursPage />, label: t.nav.tours };
  if (path === '/reseau') return { node: <NetworkPage />, label: t.nav.network };
  if (path === '/donnees') return { node: <DataPage />, label: t.nav.data };
  return {
    label: '404',
    node: (
      <div className="wrap py-24">
        <h1 className="text-step-4">{t.common.notFound}</h1>
        <a className="btn btn-ghost mt-8" href={href('/')}>{t.common.notFoundLink}</a>
      </div>
    ),
  };
}

export function App() {
  const rt = useRuntime();
  const path = usePath();
  const user = useStore(rt.user);
  const tour = useStore(rt.tours.state);
  const { node, label } = route(path);

  useEffect(() => {
    document.title = `${label ? label + ' : ' : ''}${t.brand.name}`;
    window.scrollTo({ top: 0 });
    // move focus to the new page for screen-reader and keyboard users (not on first load)
    if (performance.now() > 2000) document.getElementById('contenu')?.focus({ preventScroll: true });
  }, [path, label]);

  useEffect(() => {
    const p = rt.person();
    rt.presence.setSelf({
      v: 1, userKey: p.key, name: p.name, hue: user.hue,
      where: { path: path.slice(0, 120), label: label.slice(0, 120) },
      ...(tour.following ? { tourId: tour.following.tour.id } : tour.guiding ? { tourId: tour.guiding.tour.id } : {}),
    });
  }, [rt, path, label, user, tour.following, tour.guiding]);

  return (
    <Layout>
          <Suspense fallback={<p className="wrap py-24 text-mist">{t.common.loading}</p>}>{node}</Suspense>
    </Layout>
  );
}
