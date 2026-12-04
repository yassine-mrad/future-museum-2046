import { useState, type ReactNode } from 'react';
import { Menu, Radio, WifiOff, X } from 'lucide-react';
import { useRuntime } from '../app/context';
import { t } from '../i18n';
import { href, usePath } from '../lib/router';
import { useStore } from '../lib/store';
import { useOnline } from './primitives';
import { TourBanner } from './TourBanner';

const NAV = [
  ['/', t.nav.home],
  ['/frise', t.nav.timeline],
  ['/collections', t.nav.collections],
  ['/expositions', t.nav.exhibitions],
  ['/capsules', t.nav.capsules],
  ['/votes', t.nav.votes],
  ['/visites', t.nav.tours],
] as const;

export function LiveBadge() {
  const rt = useRuntime();
  const conn = useStore(rt.connection.state);
  const visitors = useStore(rt.presence.visitors);
  const peers = conn.status === 'online' ? Math.max(Object.keys(visitors).length, rt.connection.current?.peers().length ?? 0) : 0;
  const tone = conn.status === 'online' ? 'text-cyan' : conn.status === 'connecting' ? 'text-amber' : 'text-mist';
  const label = conn.status === 'online' ? t.status.badge(peers) : t.status[conn.status === 'off' ? 'off' : conn.status];
  return (
    <a href={href('/reseau')} className={`inline-flex items-center gap-2 rounded-sm border border-line px-2.5 py-1 font-display text-base ${tone} hover:border-ivory`}
      aria-label={`${t.nav.network} : ${conn.status === 'online' ? t.status.online(peers) : label}`} data-testid="live-badge" data-status={conn.status} data-peers={peers}>
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${conn.status === 'online' ? 'bg-cyan' : conn.status === 'connecting' ? 'bg-amber animate-pulse' : 'bg-mist/60'}`} />
      {label}
    </a>
  );
}

function ConsentBanner() {
  const rt = useRuntime();
  const settings = useStore(rt.settings);
  if (settings.p2p !== 'ask') return null;
  return (
    <section aria-labelledby="consent-title" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-vault shadow-[0_-12px_40px_rgb(0_0_0/0.45)]">
      <div className="wrap flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
        <div className="measure">
          <h2 id="consent-title" className="flex items-center gap-2 text-step-2"><Radio aria-hidden="true" className="h-5 w-5 text-cyan" />{t.consent.title}</h2>
          <p className="mt-1 text-mist">{t.consent.body}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={() => void rt.joinLive()}>{t.consent.accept}</button>
          <button type="button" className="btn btn-ghost" onClick={() => void rt.updateSettings({ p2p: 'no' })}>{t.consent.decline}</button>
        </div>
      </div>
    </section>
  );
}

function Notices() {
  const rt = useRuntime();
  const notices = useStore(rt.presence.notices);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 end-4 z-50 flex w-80 max-w-[calc(100%-2rem)] flex-col gap-2">
      {notices.map((n) => (
        <p key={n.id} className="panel px-4 py-3 text-sm shadow-[0_8px_30px_rgb(0_0_0/0.35)]">{n.text}</p>
      ))}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const rt = useRuntime();
  const path = usePath();
  const online = useOnline();
  const storageError = useStore(rt.storageError);
  const askingConsent = useStore(rt.settings).p2p === 'ask';
  // The mobile menu belongs to the page it was opened on: navigating closes it without an effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (fn: (o: boolean) => boolean) => setOpenOn(fn(open) ? path : null);

  const isActive = (p: string) => (p === '/' ? path === '/' : path.startsWith(p));
  const navLinks = (
    <ul className="flex flex-col gap-1 lg:flex-row lg:items-center lg:gap-6">
      {NAV.map(([p, label]) => (
        <li key={p}>
          <a href={href(p)} aria-current={isActive(p) ? 'page' : undefined}
            className={`block py-2 font-display text-lg tracking-wide lg:py-0 ${isActive(p) ? 'text-amber' : 'text-ivory hover:text-amber'}`}>
            {label}
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:bg-ivory focus:px-4 focus:py-2 focus:text-night">{t.skip}</a>
      <header className="sticky top-0 z-40 border-b border-line bg-night/90 backdrop-blur-sm">
        <div className="wrap flex h-16 items-center justify-between gap-4">
          <a href={href('/')} className="font-display text-xl font-bold tracking-wide text-ivory">
            Future Museum <span className="text-amber">20</span><span className="text-cyan">46</span>
          </a>
          <nav aria-label={t.nav.label} className="hidden lg:block">{navLinks}</nav>
          <div className="flex items-center gap-3">
            <LiveBadge />
            <button type="button" className="btn btn-ghost !px-2.5 lg:hidden" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)}>
              {open ? <X aria-hidden="true" className="h-5 w-5" /> : <Menu aria-hidden="true" className="h-5 w-5" />}
              <span className="sr-only">{open ? t.nav.close : t.nav.menu}</span>
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" aria-label={t.nav.label} className="wrap border-t border-line pb-4 lg:hidden">
            {navLinks}
          </nav>
        )}
      </header>
      <ConsentBanner />
      {!online && (
        <p role="status" className="border-b border-line bg-hall">
          <span className="wrap flex items-center gap-3 py-3 text-sm"><WifiOff aria-hidden="true" className="h-4 w-4 shrink-0 text-amber" />{t.offline.banner}</span>
        </p>
      )}
      {storageError && <p role="alert" className="wrap mt-4 rounded border border-alert px-4 py-3 text-alert">{storageError}</p>}
      <TourBanner />
      <main id="contenu" tabIndex={-1} className="outline-none">{children}</main>
      <footer className="mt-24 border-t border-line">
        <div className="wrap grid gap-6 py-10 text-sm text-mist md:grid-cols-[2fr_1fr]">
          <div className="space-y-2">
            <p>{t.footer.honesty}</p>
            <p>{t.footer.p2p}</p>
          </div>
          <ul className="flex flex-col gap-2 md:items-end">
            <li><a className="hover:text-ivory" href={href('/reseau')}>{t.nav.network}</a></li>
            <li><a className="hover:text-ivory" href={href('/donnees')}>{t.nav.data}</a></li>
            <li><a className="hover:text-ivory" href={href('/frise')}>{t.nav.timeline}</a></li>
          </ul>
        </div>
      </footer>
      {askingConsent && <div aria-hidden="true" className="h-56 md:h-36" />}
      <Notices />
    </>
  );
}
