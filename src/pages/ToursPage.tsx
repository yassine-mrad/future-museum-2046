import { useState, type FormEvent } from 'react';
import { useRuntime } from '../app/context';
import { DISCOVERIES, discoveryById } from '../content/discoveries';
import { ROOMS, type RoomId } from '../content/rooms';
import { t } from '../i18n';
import { href } from '../lib/router';
import { useStore } from '../lib/store';
import { quizOptions } from '../services/tour';
import { Field, PageHeader } from '../ui/primitives';
import { stepLabel } from '../ui/TourBanner';

function GuideConsole() {
  const rt = useRuntime();
  const { guiding } = useStore(rt.tours.state);
  const [room, setRoom] = useState<RoomId>('planete');
  const [disc, setDisc] = useState(DISCOVERIES[0]!.id);
  if (!guiding) return null;
  const quiz = guiding.step.kind === 'quiz' ? guiding.step : undefined;
  const answers = quiz ? guiding.answers[quiz.quizId] ?? {} : {};
  const truth = quiz ? discoveryById(quiz.discoveryId)?.year : undefined;

  return (
    <section aria-labelledby="console" className="panel p-6">
      <h2 id="console" className="text-step-2">{t.tours.guiding} : {guiding.tour.title}</h2>
      <p className="mt-1 text-mist">{t.tours.current} : <span data-testid="guide-step">{stepLabel(guiding.step)}</span></p>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); rt.tours.goTo({ kind: 'room', roomId: room }); }}>
          <Field id="g-room" label={t.tours.showRoom}>
            <select id="g-room" value={room} onChange={(e) => setRoom(e.target.value as RoomId)}>
              {ROOMS.map((r) => <option key={r.id} value={r.id}>{r.number}. {r.title}</option>)}
            </select>
          </Field>
          <button type="submit" className="btn btn-ghost">{t.tours.showRoom}</button>
        </form>
        <div className="space-y-3">
          <Field id="g-disc" label={t.tours.showDiscovery}>
            <select id="g-disc" value={disc} onChange={(e) => setDisc(e.target.value)}>
              {DISCOVERIES.map((d) => <option key={d.id} value={d.id}>{d.year}, {d.title}</option>)}
            </select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => rt.tours.goTo({ kind: 'discovery', discoveryId: disc })}>{t.tours.showDiscovery}</button>
            <button type="button" className="btn btn-future" onClick={() => rt.tours.startQuiz(disc)}>{t.tours.startQuiz}</button>
          </div>
        </div>
      </div>
      {quiz && (
        <div className="mt-6 border-t border-line pt-4" aria-live="polite">
          <p className="font-display text-step-1">{t.tours.quizQuestion(discoveryById(quiz.discoveryId)?.title ?? '')}</p>
          <ul className="mt-2 flex flex-wrap gap-4 text-sm">
            {quizOptions(quiz.discoveryId).map((y) => (
              <li key={y} className={y === truth ? 'text-amber' : 'text-mist'}>{y} : {Object.values(answers).filter((a) => a === y).length}</li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-mist">{t.tours.quizAnswers(Object.keys(answers).length)}</p>
        </div>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-line pt-4">
        <p className="text-sm text-mist" data-testid="participants">{t.tours.participants(Object.keys(guiding.participants).length)} : {Object.values(guiding.participants).map((p) => p.name).join(', ')}</p>
        <button type="button" className="btn btn-ghost ms-auto" onClick={() => rt.tours.end()}>{t.tours.end}</button>
      </div>
    </section>
  );
}

export default function ToursPage() {
  const rt = useRuntime();
  const state = useStore(rt.tours.state);
  const conn = useStore(rt.connection.state);
  const [title, setTitle] = useState<string>(t.tours.defaultTitle);
  const live = conn.status === 'online';
  const available = Object.values(state.available);

  const start = (e: FormEvent) => {
    e.preventDefault();
    rt.tours.start(title, rt.person());
  };

  return (
    <>
      <PageHeader title={t.tours.title} intro={t.tours.intro} />
      <div className="wrap space-y-12">
        {!live && (
          <p className="measure border-s-2 border-amber ps-4 text-mist">
            {t.tours.needLive} <a href={href('/reseau')} className="underline">{t.nav.network}</a>
          </p>
        )}
        <GuideConsole />
        {!state.guiding && !state.following && (
          <div className="grid gap-12 md:grid-cols-2">
            <section aria-labelledby="t-start" className="panel h-fit p-6">
              <h2 id="t-start" className="text-step-2">{t.tours.start}</h2>
              <form className="mt-4 space-y-4" onSubmit={start}>
                <Field id="t-title" label={t.tours.tourTitle}><input id="t-title" required minLength={2} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
                <button type="submit" className="btn btn-future" disabled={!live}>{t.tours.start}</button>
              </form>
            </section>
            <section aria-labelledby="t-avail">
              <h2 id="t-avail" className="text-step-2">{t.tours.available}</h2>
              {available.length === 0 ? (
                <p className="mt-4 text-mist">{t.tours.noneAvailable}</p>
              ) : (
                <ul className="mt-4 space-y-4" data-testid="available-tours">
                  {available.map((a) => (
                    <li key={a.tour.id} className="border-t border-dashed border-cyan/60 pt-3">
                      <p className="font-display text-step-1">{a.tour.title}</p>
                      <p className="text-sm text-mist">{t.tours.guide} : {a.tour.guide.name}, {stepLabel(a.step)}</p>
                      <button type="button" className="btn btn-future mt-2" onClick={() => rt.tours.join(a.tour.id)}>{t.tours.join}</button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
        {state.following && (
          <p className="text-mist">{t.tours.following} : {state.following.tour.title}. {t.tours.current} : {stepLabel(state.following.step)}</p>
        )}
      </div>
    </>
  );
}
