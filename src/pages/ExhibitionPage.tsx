import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ExternalLink, Trash2 } from 'lucide-react';
import { useRuntime } from '../app/context';
import { collectionById } from '../content/collections';
import { DISCOVERIES, discoveryById } from '../content/discoveries';
import { ROOMS, roomById, type RoomId } from '../content/rooms';
import type { ExhibitItem } from '../domain/schemas';
import { t } from '../i18n';
import { compressImage } from '../lib/image';
import { href, inviteUrl } from '../lib/router';
import { useStore } from '../lib/store';
import { relativeTime, safeHttpsUrl, textDiff } from '../lib/text';
import { EraTag, Field, LiveMark } from '../ui/primitives';
import { Reactions } from '../ui/Reactions';
import { VoteButton } from '../ui/VoteButton';
import { Gallery } from '../ui/Gallery';
import { useExhibitions } from './ExhibitionsPage';

/**
 * Uncontrolled field bound to a Y.Text: local keystrokes become minimal diffs; remote changes
 * update the field while keeping the caret where the visitor was typing.
 */
function CollabField({ id, label, value, multiline, max, onEdit, onCommit }: {
  id: string; label: string; value: string; multiline?: boolean; max: number;
  onEdit: (v: string) => void; onCommit: () => void;
}) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const dirty = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || el.value === value) return;
    const focused = document.activeElement === el;
    const [s, e] = [el.selectionStart ?? 0, el.selectionEnd ?? 0];
    const diff = textDiff(el.value, value);
    el.value = value;
    if (focused && diff) {
      const shift = (p: number) => (p > diff.index ? Math.max(diff.index, p + diff.insert.length - diff.remove) : p);
      el.setSelectionRange(shift(s), shift(e));
    }
  }, [value]);
  const props = {
    id, ref, defaultValue: value, maxLength: max,
    onInput: () => { dirty.current = true; onEdit(ref.current!.value); },
    onBlur: () => { if (dirty.current) { dirty.current = false; onCommit(); } },
  };
  return (
    <Field id={id} label={label}>
      {multiline ? <textarea rows={6} {...props} /> : <input {...props} className="!font-display !text-step-2" />}
    </Field>
  );
}

function ItemView({ item, onRemove }: { item: ExhibitItem; onRemove: () => void }) {
  const d = item.kind === 'curated' ? discoveryById(item.discoveryId) : undefined;
  const era = item.kind === 'curated' ? d?.era ?? 'reel' : item.era;
  const year = item.kind === 'curated' ? d?.year : item.year;
  const title = item.kind === 'curated' ? d?.title : item.title;
  const link = item.kind === 'custom' ? safeHttpsUrl(item.reference) : undefined;
  return (
    <li className={`relative border-s-2 py-1 ps-5 ${era === 'reel' ? 'border-amber' : 'border-dashed border-cyan'}`} data-testid="exhibit-item">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-display text-step-1 tabular-nums">{year}</span>
        <EraTag era={era} />
        {item.kind === 'custom' && <span className="text-xs text-mist">{item.era === 'reel' ? t.common.unverified : ''}</span>}
      </div>
      <h3 className="mt-1 text-step-2">
        {item.kind === 'curated' ? <a href={href(`/decouvertes/${item.discoveryId}`)} className="hover:text-amber">{title}</a> : title}
      </h3>
      {item.kind === 'curated' && <p className="mt-1 text-mist">{d?.summary}</p>}
      {item.kind === 'curated' && item.note && <p className="mt-2 italic">« {item.note} »</p>}
      {item.kind === 'curated' && d && <div className="mt-3"><VoteButton discoveryId={d.id} title={d.title} /></div>}
      {item.kind === 'custom' && item.text && <p className="mt-1 whitespace-pre-line text-mist">{item.text}</p>}
      {item.kind === 'custom' && item.image && (
        <img src={item.image} alt={item.imageAlt ?? ''} loading="lazy" decoding="async" className="mt-3 max-h-72 rounded border border-line" />
      )}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-flex items-center gap-1 text-sm underline">
          <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />{new URL(link).hostname}
        </a>
      )}
      <p className="mt-2 text-sm text-mist">{t.exhibitions.addedBy(item.addedBy.name)}, {relativeTime(item.addedAt)}</p>
      <button type="button" onClick={onRemove} className="absolute end-0 top-1 rounded p-2 text-mist hover:text-alert" aria-label={`${t.exhibitions.remove} : ${title ?? ''}`}>
        <Trash2 aria-hidden="true" className="h-4 w-4" />
      </button>
    </li>
  );
}

function AddCurated({ onAdd }: { onAdd: (discoveryId: string, note: string) => void }) {
  const [id, setId] = useState('');
  const [note, setNote] = useState('');
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (id) { onAdd(id, note); setId(''); setNote(''); } }}>
      <Field id="add-curated" label={t.exhibitions.choose}>
        <select id="add-curated" value={id} onChange={(e) => setId(e.target.value)} required>
          <option value="">{t.exhibitions.choose}</option>
          {ROOMS.map((r) => (
            <optgroup key={r.id} label={`${r.number}. ${r.title}`}>
              {DISCOVERIES.filter((d) => d.room === r.id).map((d) => (
                <option key={d.id} value={d.id}>{d.year}, {d.title}{d.era === 'futur' ? ` (${t.era.futur.toLowerCase()})` : ''}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field id="add-note" label={t.exhibitions.note}>
        <input id="add-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <button type="submit" className="btn btn-ghost">{t.exhibitions.add}</button>
    </form>
  );
}

/** Cover editor: the file is compressed on this device before it enters the shared document. */
function CoverField({ hasCover, onSet, onRemove }: { hasCover: boolean; onSet: (image: string, alt: string) => void; onRemove: () => void }) {
  const [image, setImage] = useState<string>();
  const [alt, setAlt] = useState('');
  const [error, setError] = useState<string>();
  return (
    <div className="space-y-3">
      <Field id="cover-file" label={t.images.coverLabel}>
        <input id="cover-file" type="file" accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            setError(undefined);
            if (!file) return setImage(undefined);
            try { setImage(await compressImage(file)); } catch (err) { setError((err as Error).message); e.target.value = ''; }
          }} />
      </Field>
      {image && (
        <>
          <img src={image} alt="" className="max-h-32 rounded border border-line" />
          <Field id="cover-alt" label={t.exhibitions.itemImageAlt}><input id="cover-alt" maxLength={200} value={alt} onChange={(e) => setAlt(e.target.value)} /></Field>
          <button type="button" className="btn btn-ghost" onClick={() => { try { onSet(image, alt); setImage(undefined); setAlt(''); } catch (err) { setError((err as Error).message); } }}>{t.images.coverSet}</button>
        </>
      )}
      {hasCover && !image && <button type="button" className="btn btn-ghost" onClick={onRemove}>{t.images.coverRemove}</button>}
      {error && <p role="alert" className="text-alert">{error}</p>}
    </div>
  );
}

function AddCustom({ onAdd }: { onAdd: (v: { title: string; year: number; era: 'reel' | 'futur'; text: string; image?: string; imageAlt?: string; reference?: string }) => void }) {
  const [title, setTitle] = useState('');
  const [year, setYear] = useState(2040);
  const [text, setText] = useState('');
  const [image, setImage] = useState<string>();
  const [imageAlt, setImageAlt] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string>();
  const era = year > 2026 ? 'futur' : 'reel';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    if (reference && !safeHttpsUrl(reference)) return setError('Le lien doit commencer par https://');
    if (image && !imageAlt.trim()) return setError(t.images.altRequired);
    onAdd({ title, year, era, text, image, imageAlt: image ? imageAlt : undefined, reference: reference ? safeHttpsUrl(reference) : undefined });
    setTitle(''); setText(''); setImage(undefined); setImageAlt(''); setReference('');
  };

  return (
    <form className="space-y-3" onSubmit={submit}>
      <Field id="c-title" label={t.exhibitions.itemTitle}><input id="c-title" required minLength={2} maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <div className="grid grid-cols-[8rem_1fr] items-end gap-3">
        <Field id="c-year" label={t.exhibitions.itemYear}>
          <input id="c-year" type="number" min={2006} max={2046} required value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </Field>
        <p className="pb-2"><EraTag era={era} /></p>
      </div>
      <Field id="c-text" label={t.exhibitions.itemText}><textarea id="c-text" rows={3} maxLength={1200} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <Field id="c-image" label={t.exhibitions.itemImage}>
        <input id="c-image" type="file" accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            setError(undefined);
            if (!f) return setImage(undefined);
            try { setImage(await compressImage(f)); } catch (err) { setError((err as Error).message); e.target.value = ''; }
          }} />
      </Field>
      {image && (
        <>
          <img src={image} alt="" className="max-h-40 rounded border border-line" />
          <Field id="c-alt" label={t.exhibitions.itemImageAlt}><input id="c-alt" required maxLength={200} value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} /></Field>
        </>
      )}
      <Field id="c-ref" label={t.exhibitions.itemReference}><input id="c-ref" type="url" inputMode="url" placeholder="https://" maxLength={500} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      {error && <p role="alert" className="text-alert">{error}</p>}
      <button type="submit" className="btn btn-ghost">{t.exhibitions.add}</button>
    </form>
  );
}

export default function ExhibitionPage({ id }: { id: string }) {
  const rt = useRuntime();
  const list = useExhibitions();
  const remote = useStore(rt.exhibitions.remoteActivity);
  const visitors = Object.values(useStore(rt.presence.visitors));
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const roomCode = useStore(rt.settings).roomCode;
  const ex = list.find((e) => e.id === id);

  if (!ex) {
    return (
      <div className="wrap py-24">
        <h1 className="text-step-3">{t.exhibitions.notFound}</h1>
        <a className="btn btn-ghost mt-8" href={href('/expositions')}>{t.nav.exhibitions}</a>
      </div>
    );
  }
  const room = roomById(ex.theme)!;
  const here = visitors.filter((v) => v.where.path === `/expositions/${id}`);
  const me = rt.person();
  const source = ex.basedOn ? collectionById(ex.basedOn) : undefined;
  const visitorImages = [
    ...(ex.cover ? [{ thumb: ex.cover, full: ex.cover, alt: ex.coverAlt ?? '', caption: ex.coverAlt ?? ex.title }] : []),
    ...ex.items.flatMap((i) => (i.kind === 'custom' && i.image ? [{ thumb: i.image, full: i.image, alt: i.imageAlt ?? '', caption: i.title, credit: t.exhibitions.addedBy(i.addedBy.name) }] : [])),
  ];
  const guard = (fn: () => void) => { try { setError(undefined); fn(); } catch (e) { setError((e as Error).message); } };

  return (
    <article className="wrap py-12">
      <nav aria-label={t.common.breadcrumb} className="text-sm text-mist"><a href={href('/expositions')} className="hover:text-ivory">{t.nav.exhibitions}</a></nav>
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm" aria-live="polite">
        <span className="text-mist">{t.common.room} {room.number}, {room.title}</span>
        {source && <a className="text-mist underline hover:text-ivory" href={href(`/collections/${source.slug}`)}>{t.exhibitions.basedOn} : {source.title}</a>}
        {here.map((v) => <span key={v.peerId} className="rounded-sm border border-dashed border-cyan px-2 py-0.5 text-cyan">{t.exhibitions.liveEdit(v.name)}</span>)}
        <LiveMark at={remote[id]}><span className="text-cyan" data-testid="remote-change">{t.exhibitions.remoteChange}</span></LiveMark>
      </div>

      {ex.cover && (
        <figure className="mt-6">
          <img src={ex.cover} alt={ex.coverAlt ?? ''} className="aspect-[21/9] w-full rounded-sm border border-line object-cover" data-testid="exhibition-cover" />
        </figure>
      )}

      <div className="mt-6 grid gap-12 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <CollabField id="ex-title-edit" label={t.exhibitions.formTitle} value={ex.title} max={120}
            onEdit={(v) => rt.exhibitions.editText(id, 'title', v, me)} onCommit={() => rt.exhibitions.logEdit(id, 'title', me)} />
          <CollabField id="ex-desc-edit" label={t.exhibitions.formDescription} value={ex.description} max={4000} multiline
            onEdit={(v) => rt.exhibitions.editText(id, 'description', v, me)} onCommit={() => rt.exhibitions.logEdit(id, 'description', me)} />
          <Field id="ex-theme-edit" label={t.exhibitions.formTheme}>
            <select id="ex-theme-edit" value={ex.theme} onChange={(e) => rt.exhibitions.setTheme(id, e.target.value as RoomId, me)}>
              {ROOMS.map((r) => <option key={r.id} value={r.id}>{r.number}. {r.title}</option>)}
            </select>
          </Field>

          <section aria-labelledby="items-title" className="pt-6">
            <h2 id="items-title" className="text-step-3">{t.exhibitions.items(ex.items.length)}</h2>
            <ul className="mt-6 space-y-8">
              {ex.items.map((item) => <ItemView key={item.id} item={item} onRemove={() => rt.exhibitions.removeItem(id, item.id, me)} />)}
            </ul>
            {error && <p role="alert" className="mt-4 text-alert">{error}</p>}
            {visitorImages.length > 0 && (
              <section className="mt-10" aria-labelledby="visitor-gallery">
                <h3 id="visitor-gallery" className="mb-4 text-step-1">{t.images.visitorGallery}</h3>
                <Gallery label={t.images.visitorGallery} items={visitorImages} />
              </section>
            )}
            <div className="mt-10 grid gap-8 md:grid-cols-2">
              <section className="panel p-5" aria-labelledby="add-curated-title">
                <h3 id="add-curated-title" className="mb-4 text-step-1">{t.exhibitions.addCurated}</h3>
                <AddCurated onAdd={(discoveryId, note) => guard(() => rt.exhibitions.addItem(id, { kind: 'curated', discoveryId, note: note || undefined }, me))} />
              </section>
              <section className="panel p-5" aria-labelledby="add-custom-title">
                <h3 id="add-custom-title" className="mb-4 text-step-1">{t.exhibitions.addCustom}</h3>
                <AddCustom onAdd={(v) => guard(() => rt.exhibitions.addItem(id, { kind: 'custom', ...v }, me))} />
              </section>
            </div>
          </section>
        </div>

        <aside className="space-y-10">
          <CoverField hasCover={!!ex.cover} onSet={(image, alt) => rt.exhibitions.setCover(id, { image, alt }, me)} onRemove={() => rt.exhibitions.setCover(id, undefined, me)} />
          <div className="space-y-3">
            <p className="text-sm text-mist">{t.exhibitions.shareHint}</p>
            <button type="button" className="btn btn-ghost" onClick={() => void navigator.clipboard?.writeText(inviteUrl(roomCode, `/expositions/${id}`)).then(() => setCopied(true))}>
              {copied ? t.exhibitions.inviteCopied : t.exhibitions.invite}
            </button>
          </div>
          <section aria-labelledby="reactions-title">
            <h2 id="reactions-title" className="label">{t.exhibitions.reactions}</h2>
            <div className="mt-3 flex flex-wrap gap-2" data-testid="exhibition-reactions"><Reactions targetId={id} /></div>
          </section>
          <section aria-labelledby="contrib-title">
            <h2 id="contrib-title" className="label">{t.exhibitions.contributors}</h2>
            <ul className="mt-3 space-y-1">
              {ex.contributors.map((c) => <li key={c.key}>{c.name}{c.key === me.key && <span className="text-mist"> ({t.common.you})</span>}</li>)}
            </ul>
          </section>
          <section aria-labelledby="log-title">
            <h2 id="log-title" className="label">{t.exhibitions.history}</h2>
            <ol className="mt-3 space-y-3 text-sm" data-testid="exhibition-log">
              {[...ex.log].reverse().slice(0, 30).map((l) => (
                <li key={l.id}>
                  <span className="text-ivory">{l.by.name}</span> <span className="text-mist">{t.exhibitions.log[l.action]}</span>
                  <span className="block text-xs text-mist">{relativeTime(l.at)}</span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </article>
  );
}
