import { useMemo, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useRuntime } from '../app/context';
import { collectionById } from '../content/collections';
import { discoveryById } from '../content/discoveries';
import { ROOMS, ROOM_IDS, roomById, type RoomId } from '../content/rooms';
import { t } from '../i18n';
import { hashQuery, href, navigate } from '../lib/router';
import { useStore } from '../lib/store';
import { relativeTime } from '../lib/text';
import { Field, LiveMark, PageHeader, RoomMotif } from '../ui/primitives';

export function useExhibitions() {
  const rt = useRuntime();
  return useStore({ get: rt.exhibitions.list, subscribe: rt.exhibitions.subscribe });
}

export default function ExhibitionsPage() {
  const rt = useRuntime();
  const list = useExhibitions();
  const invalid = useStore(rt.exhibitions.invalidCount);
  const remote = useStore(rt.exhibitions.remoteActivity);
  const settings = useStore(rt.settings);
  const q = useMemo(() => hashQuery(), []);
  const pendingDiscovery = discoveryById(q.get('ajouter') ?? '');
  const presetRoom = (ROOM_IDS as readonly string[]).includes(q.get('salle') ?? '') ? (q.get('salle') as RoomId) : pendingDiscovery?.room ?? 'planete';
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [theme, setTheme] = useState<RoomId>(presetRoom);
  const [error, setError] = useState<string>();
  const visible = list.filter((e) => !settings.hidden.includes(e.id));

  const create = (e: FormEvent) => {
    e.preventDefault();
    try {
      const id = rt.exhibitions.create({ title, description, theme }, rt.person());
      if (pendingDiscovery) rt.exhibitions.addItem(id, { kind: 'curated', discoveryId: pendingDiscovery.id }, rt.person());
      navigate(`/expositions/${id}`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const addHere = (id: string) => {
    if (!pendingDiscovery) return;
    rt.exhibitions.addItem(id, { kind: 'curated', discoveryId: pendingDiscovery.id }, rt.person());
    navigate(`/expositions/${id}`);
  };

  return (
    <>
      <PageHeader title={t.exhibitions.title} intro={t.exhibitions.intro} />
      <div className="wrap grid gap-14 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="ex-list">
          <h2 id="ex-list" className="sr-only">{t.exhibitions.title}</h2>
          {pendingDiscovery && (
            <p role="status" className="mb-6 border border-dashed border-cyan px-4 py-3 text-cyan">
              {t.discovery.addToExhibition} : « {pendingDiscovery.title} »
            </p>
          )}
          {invalid > 0 && <p className="mb-6 text-sm text-alert">{t.exhibitions.invalid(invalid)}</p>}
          {visible.length === 0 ? (
            <p className="text-step-1 text-mist">{t.exhibitions.empty}</p>
          ) : (
            <ul className="divide-y divide-line border-y border-line" data-testid="exhibition-list">
              {visible.map((ex) => {
                const room = roomById(ex.theme)!;
                return (
                  <li key={ex.id} className="relative flex gap-5 py-6">
                    {ex.cover
                      ? <img src={ex.cover} alt="" className="hidden h-20 w-28 shrink-0 rounded-sm border border-line object-cover sm:block" />
                      : <RoomMotif room={room} className="hidden h-20 w-20 shrink-0 text-amber/40 sm:block" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-mist">{t.common.room} {room.number}, {room.title}</p>
                      <a href={href(`/expositions/${ex.id}`)} className="mt-1 block font-display text-step-2 leading-tight hover:text-amber">{ex.title}</a>
                      {ex.basedOn && collectionById(ex.basedOn) && <p className="text-sm text-cyan">{t.exhibitions.copyOf(collectionById(ex.basedOn)!.title)}</p>}
                      <p className="mt-1 line-clamp-2 text-mist">{ex.description}</p>
                      <p className="mt-2 text-sm text-mist">
                        {t.exhibitions.items(ex.items.length)}, {ex.contributors.length} {t.exhibitions.contributors.toLowerCase()}, {relativeTime(ex.log.at(-1)?.at ?? ex.createdAt)}
                        <LiveMark at={remote[ex.id]}><span className="ms-2 text-cyan">{t.exhibitions.remoteChange}</span></LiveMark>
                      </p>
                    </div>
                    {pendingDiscovery && (
                      <button type="button" className="btn btn-future self-center" onClick={() => addHere(ex.id)}>
                        <Plus aria-hidden="true" className="h-4 w-4" />{t.exhibitions.add}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="ex-create" className="panel h-fit p-6">
          <h2 id="ex-create" className="text-step-2">{t.exhibitions.create}</h2>
          <form className="mt-5 space-y-4" onSubmit={create}>
            <Field id="ex-title" label={t.exhibitions.formTitle}>
              <input id="ex-title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field id="ex-desc" label={t.exhibitions.formDescription}>
              <textarea id="ex-desc" rows={4} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <Field id="ex-theme" label={t.exhibitions.formTheme}>
              <select id="ex-theme" value={theme} onChange={(e) => setTheme(e.target.value as RoomId)}>
                {ROOMS.map((r) => <option key={r.id} value={r.id}>{r.number}. {r.title}</option>)}
              </select>
            </Field>
            {error && <p role="alert" className="text-alert">{error}</p>}
            <button type="submit" className="btn btn-primary w-full justify-center">{t.exhibitions.create}</button>
          </form>
        </section>
      </div>
    </>
  );
}
