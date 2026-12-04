import { useState, type FormEvent } from 'react';
import { EyeOff, HandHeart, Lightbulb, Sparkles, Sprout } from 'lucide-react';
import { useRuntime } from '../app/context';
import { CapsuleRepository } from '../domain/records';
import { CAPSULE_THEMES, REACTION_TYPES, reactionId, type CapsuleTheme, type ReactionType } from '../domain/schemas';
import { t } from '../i18n';
import { useStore } from '../lib/store';
import { relativeTime } from '../lib/text';
import { Field, PageHeader } from '../ui/primitives';

const REACTION_ICON: Record<ReactionType, typeof Sprout> = { espoir: Sprout, inspirant: Lightbulb, solidaire: HandHeart, merci: Sparkles };

export default function CapsulesPage() {
  const rt = useRuntime();
  const { capsules, reactions } = useStore(rt.records.snapshot);
  const settings = useStore(rt.settings);
  const user = useStore(rt.user);
  const [message, setMessage] = useState('');
  const [theme, setTheme] = useState<CapsuleTheme>('lien');
  const [anonymous, setAnonymous] = useState(user.anonymous);
  const [filter, setFilter] = useState<CapsuleTheme | 'all'>('all');
  const [status, setStatus] = useState<string>();
  const [error, setError] = useState<string>();

  const visible = capsules.filter((c) => (filter === 'all' || c.theme === filter) && !settings.hidden.includes(c.id));
  const hiddenHere = capsules.filter((c) => settings.hidden.includes(c.id)).length;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      const p = rt.person();
      await rt.capsules.create(message, theme, anonymous ? { ...p, name: t.common.anonymous } : p);
      setMessage('');
      setStatus(t.capsules.sent);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <>
      <PageHeader title={t.capsules.title} intro={t.capsules.intro}>
        <p className="measure mt-4 border-s-2 border-dashed border-cyan ps-4 text-sm text-mist">{t.capsules.honesty}</p>
      </PageHeader>
      <div className="wrap grid gap-14 lg:grid-cols-[22rem_1fr]">
        <section aria-labelledby="cap-form" className="panel h-fit p-6">
          <h2 id="cap-form" className="text-step-2">{t.capsules.send}</h2>
          <form className="mt-5 space-y-4" onSubmit={submit}>
            <Field id="cap-msg" label={t.capsules.message} help={`${message.length}/280`}>
              <textarea id="cap-msg" rows={4} required minLength={3} maxLength={280} placeholder={t.capsules.placeholder}
                value={message} onChange={(e) => setMessage(e.target.value)} aria-describedby="cap-msg-help" />
            </Field>
            <div className="flex flex-wrap gap-2">
              {t.capsules.examples.map((ex) => (
                <button key={ex} type="button" className="rounded-sm border border-line px-2 py-1 text-start text-xs text-mist hover:border-ivory hover:text-ivory" onClick={() => setMessage(ex)}>{ex}</button>
              ))}
            </div>
            <Field id="cap-theme" label={t.capsules.theme}>
              <select id="cap-theme" value={theme} onChange={(e) => setTheme(e.target.value as CapsuleTheme)}>
                {CAPSULE_THEMES.map((th) => <option key={th} value={th}>{t.capsules.themes[th]}</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />{t.capsules.anonymous}</label>
            {error && <p role="alert" className="text-alert">{error}</p>}
            <p role="status" className="text-sm text-cyan">{status}</p>
            <button type="submit" className="btn btn-primary w-full justify-center">{t.capsules.send}</button>
          </form>
        </section>

        <section aria-labelledby="cap-list">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="cap-list" className="text-step-2">{t.capsules.count(visible.length)}</h2>
            <div className="w-56">
              <label htmlFor="cap-filter" className="label mb-1.5">{t.capsules.filter}</label>
              <select id="cap-filter" value={filter} onChange={(e) => setFilter(e.target.value as CapsuleTheme | 'all')}>
                <option value="all">{t.capsules.all}</option>
                {CAPSULE_THEMES.map((th) => <option key={th} value={th}>{t.capsules.themes[th]}</option>)}
              </select>
            </div>
          </div>
          {visible.length === 0 ? (
            <p className="mt-8 text-step-1 text-mist">{t.capsules.empty}</p>
          ) : (
            <ul className="mt-8 columns-1 gap-8 md:columns-2" data-testid="capsule-list">
              {visible.map((c) => {
                const counts = CapsuleRepository.reactionCounts(reactions, c.id);
                return (
                  <li key={c.id} className="mb-8 break-inside-avoid border-t border-dashed border-cyan/60 pt-4">
                    <p className="text-sm text-mist">{t.capsules.themes[c.theme]}, {relativeTime(c.createdAt)}</p>
                    <blockquote className="mt-2 font-display text-step-2 leading-snug">« {c.message} »</blockquote>
                    <p className="mt-2 text-sm text-mist">{c.author.name}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {REACTION_TYPES.map((r) => {
                        const Icon = REACTION_ICON[r];
                        const mine = reactions.some((x) => x.id === reactionId(c.id, r, user.userKey));
                        const n = counts[r] ?? 0;
                        return (
                          <button key={r} type="button" disabled={mine} aria-pressed={mine}
                            aria-label={t.capsules.reactLabel(t.capsules.reactions[r], n)}
                            onClick={() => void rt.capsules.react(c.id, r, user.userKey)}
                            className={`inline-flex min-h-9 items-center gap-1.5 rounded-sm border px-2.5 text-sm ${mine ? 'border-amber text-amber' : 'border-line text-mist hover:border-ivory hover:text-ivory'}`}>
                            <Icon aria-hidden="true" className="h-4 w-4" />{n > 0 && <span className="tabular-nums">{n}</span>}
                          </button>
                        );
                      })}
                      <button type="button" className="ms-auto rounded p-2 text-mist hover:text-ivory" aria-label={t.common.hide}
                        onClick={() => void rt.updateSettings({ hidden: [...settings.hidden, c.id] })}>
                        <EyeOff aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {hiddenHere > 0 && (
            <p className="mt-4 text-sm text-mist">
              {t.common.hiddenCount(hiddenHere)}{' '}
              <button type="button" className="underline" onClick={() => void rt.updateSettings({ hidden: settings.hidden.filter((h) => !capsules.some((c) => c.id === h)) })}>{t.common.unhide}</button>
            </p>
          )}
        </section>
      </div>
    </>
  );
}
