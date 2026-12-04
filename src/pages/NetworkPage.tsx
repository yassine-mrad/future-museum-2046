import { useState, type FormEvent } from 'react';
import { useRuntime } from '../app/context';
import { ROOM_CODE } from '../app/runtime';
import { t } from '../i18n';
import { useStore } from '../lib/store';
import { relativeTime } from '../lib/text';
import type { ChannelStats } from '../p2p/types';
import { Field, PageHeader } from '../ui/primitives';

const COMPARE = [
  ['Où vivent les données', 'Dans une base centrale, chez l’hébergeur', 'Dans le navigateur de chaque visiteur'],
  ['Qui transporte les modifications', 'Le serveur reçoit et redistribue tout', 'Les navigateurs, directement (WebRTC)'],
  ['Si le serveur tombe', 'Plus personne ne peut contribuer', 'Le musée reste utilisable, hors connexion compris'],
  ['Infrastructure à maintenir', 'API, base de données, sauvegardes, montée en charge', 'Un hébergement statique et un service de mise en relation'],
  ['Limites', 'Coût et dépendance au fournisseur', 'Disponibilité des pairs, identités non vérifiées, maillage limité à quelques dizaines de visiteurs par salon'],
];

export default function NetworkPage() {
  const rt = useRuntime();
  const conn = useStore(rt.connection.state);
  const settings = useStore(rt.settings);
  const visitors = useStore(rt.presence.visitors);
  const sync = useStore(rt.sync.status);
  const [code, setCode] = useState(settings.roomCode);
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const peers = rt.connection.current?.peers() ?? [];
  // Read from memory on each render (re-rendered by visitor/sync/connection changes): no polling.
  const stats: Record<string, ChannelStats> = rt.connection.current?.stats() ?? {};

  const invite = `${location.origin}${location.pathname}?salon=${encodeURIComponent(settings.roomCode)}#/`;
  const join = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    const c = code.trim().toLowerCase();
    if (!ROOM_CODE.test(c)) return setError('Code de salon invalide : 3 à 40 caractères, lettres minuscules, chiffres et tirets.');
    await rt.joinLive(c);
  };
  const analyse = () => peers.forEach((p) => void rt.presence.refreshRoute(p));

  return (
    <>
      <PageHeader title={t.network.title} intro={t.network.intro} />
      <div className="wrap grid gap-14 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-14">
          <section aria-labelledby="n-status">
            <h2 id="n-status" className="text-step-2">{conn.status === 'online' ? t.status.online(peers.length) : t.status[conn.status === 'off' ? 'off' : conn.status]}</h2>
            {conn.issue && <p role="status" className="mt-2 text-amber">{conn.issue}</p>}
            <p className="mt-2 text-sm text-mist" data-testid="sync-status">
              {sync.lastSyncAt ? t.network.lastSync(relativeTime(sync.lastSyncAt)) : t.network.neverSynced}
              {sync.pendingLocal > 0 && <span className="block text-amber">{t.network.pending(sync.pendingLocal)}</span>}
            </p>
          </section>

          <section aria-labelledby="n-peers">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="n-peers" className="text-step-2">{t.network.peers}</h2>
              {peers.length > 0 && <button type="button" className="btn btn-ghost !min-h-9 !py-1 !text-base" onClick={analyse}>{t.network.refresh}</button>}
            </div>
            {peers.length === 0 ? (
              <p className="mt-4 text-mist">{t.network.noPeers}</p>
            ) : (
              <ul className="mt-4 divide-y divide-line border-y border-line" data-testid="peer-list">
                {peers.map((p) => {
                  const v = visitors[p];
                  const route = v?.route ?? 'unknown';
                  return (
                    <li key={p} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
                      <span className="font-display text-lg">{v?.name ?? t.network.identifying}</span>
                      {v && <span className="text-sm text-mist">{v.where.label}</span>}
                      <span className={`ms-auto text-sm ${route === 'relay' ? 'text-amber' : route === 'unknown' ? 'text-mist' : 'text-cyan'}`} data-testid="peer-route" data-route={route}>
                        {t.network.route[route]}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="n-signal">
            <h2 id="n-signal" className="text-step-2">{t.network.signaling}</h2>
            <p className="measure mt-3 text-mist">{t.network.signalingBody}</p>
            {conn.signaling && (
              <p className="mt-3 text-sm">
                {conn.signaling.description}
                {conn.signaling.relays.length > 0 && <span className="block break-all text-mist">{conn.signaling.relays.join(', ')}</span>}
              </p>
            )}
            <figure className="mt-6 overflow-x-auto">
              <svg viewBox="0 0 640 200" role="img" aria-labelledby="diag-title" className="min-w-[32rem] w-full">
                <title id="diag-title">Le navigateur A et le navigateur B échangent leurs données directement par un canal WebRTC ; le service de mise en relation ne voit que les informations de connexion chiffrées.</title>
                <rect x="10" y="120" width="150" height="60" rx="4" fill="none" stroke="currentColor" className="text-ivory" />
                <text x="85" y="156" textAnchor="middle" className="fill-ivory font-display text-[18px]">Navigateur A</text>
                <rect x="480" y="120" width="150" height="60" rx="4" fill="none" stroke="currentColor" className="text-ivory" />
                <text x="555" y="156" textAnchor="middle" className="fill-ivory font-display text-[18px]">Navigateur B</text>
                <line x1="160" y1="150" x2="480" y2="150" stroke="currentColor" strokeWidth="3" className="text-cyan" />
                <text x="320" y="140" textAnchor="middle" className="fill-cyan text-[14px]">Données du musée (WebRTC, chiffré DTLS)</text>
                <rect x="245" y="10" width="150" height="50" rx="4" fill="none" stroke="currentColor" strokeDasharray="5 5" className="text-mist" />
                <text x="320" y="40" textAnchor="middle" className="fill-mist text-[14px]">Mise en relation</text>
                <line x1="85" y1="120" x2="260" y2="60" stroke="currentColor" strokeDasharray="4 6" className="text-mist" />
                <line x1="555" y1="120" x2="380" y2="60" stroke="currentColor" strokeDasharray="4 6" className="text-mist" />
                <text x="320" y="85" textAnchor="middle" className="fill-mist text-[12px]">offres SDP et candidats ICE chiffrés, une seule fois</text>
              </svg>
            </figure>
          </section>

          <section aria-labelledby="n-stats">
            <h2 id="n-stats" className="text-step-2">{t.network.stats}</h2>
            <p className="mt-1 text-sm text-mist">{t.network.rejectedHelp}</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[28rem] text-start text-sm" data-testid="stats-table">
                <thead className="text-mist">
                  <tr><th scope="col" className="py-2 text-start font-normal">{t.network.channel}</th><th scope="col" className="text-end font-normal">{t.network.sent}</th><th scope="col" className="text-end font-normal">{t.network.received}</th><th scope="col" className="text-end font-normal">{t.network.rejected}</th></tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {Object.entries(stats).map(([name, s]) => (
                    <tr key={name}><th scope="row" className="py-2 text-start font-normal">{name}</th><td className="text-end">{s.sent}</td><td className="text-end">{s.received}</td><td className={`text-end ${s.rejected ? 'text-alert' : ''}`}>{s.rejected}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="n-compare">
            <h2 id="n-compare" className="text-step-2">{t.network.compareTitle}</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[36rem] text-sm">
                <thead><tr className="text-mist"><th scope="col" className="py-2 text-start font-normal"></th><th scope="col" className="text-start font-normal">Client-serveur</th><th scope="col" className="text-start font-normal">Ce musée (pair-à-pair)</th></tr></thead>
                <tbody className="divide-y divide-line align-top">
                  {COMPARE.map(([k, a, b]) => <tr key={k}><th scope="row" className="py-3 pe-4 text-start font-normal text-mist">{k}</th><td className="py-3 pe-4">{a}</td><td className="py-3">{b}</td></tr>)}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="space-y-8">
          <form onSubmit={join} className="panel space-y-4 p-6">
            <Field id="n-room" label={t.network.room} help={t.network.roomHelp}>
              <input id="n-room" value={code} onChange={(e) => setCode(e.target.value)} aria-describedby="n-room-help" autoCapitalize="none" spellCheck={false} />
            </Field>
            {error && <p role="alert" className="text-alert">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-primary">{conn.status === 'off' ? t.network.join : t.network.reconnect}</button>
              {conn.status !== 'off' && <button type="button" className="btn btn-ghost" onClick={() => void rt.leaveLive()}>{t.network.leave}</button>}
            </div>
          </form>
          <div className="panel space-y-3 p-6">
            <p className="label">{t.network.invite}</p>
            <p className="break-all text-sm">{invite}</p>
            <button type="button" className="btn btn-ghost" onClick={() => void navigator.clipboard?.writeText(invite).then(() => setCopied(true))}>
              {copied ? t.network.copied : t.network.copy}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
