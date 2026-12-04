import { Compass } from 'lucide-react';
import { useRuntime } from '../app/context';
import { discoveryById } from '../content/discoveries';
import { roomById } from '../content/rooms';
import type { TourStep } from '../domain/schemas';
import { t } from '../i18n';
import { href } from '../lib/router';
import { useStore } from '../lib/store';
import { quizOptions } from '../services/tour';

export function stepLabel(step: TourStep): string {
  switch (step.kind) {
    case 'room': return `${t.tours.steps.room} : ${roomById(step.roomId)?.title ?? ''}`;
    case 'discovery': return `${t.tours.steps.discovery} : ${discoveryById(step.discoveryId)?.title ?? ''}`;
    case 'quiz': return `${t.tours.steps.quiz} : ${discoveryById(step.discoveryId)?.title ?? ''}`;
    default: return t.tours.steps[step.kind];
  }
}

/** Persistent strip shown while guiding or following a tour; participants answer quizzes here. */
export function TourBanner() {
  const rt = useRuntime();
  const { guiding, following } = useStore(rt.tours.state);
  if (!guiding && !following) return null;

  if (guiding) {
    const answers = guiding.step.kind === 'quiz' ? Object.keys(guiding.answers[guiding.step.quizId] ?? {}).length : undefined;
    return (
      <aside aria-label={t.tours.guiding} className="border-b border-dashed border-cyan/60 bg-cyan-deep/30" data-testid="tour-banner">
        <div className="wrap flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
          <span className="flex items-center gap-2 font-display text-lg text-cyan"><Compass aria-hidden="true" className="h-5 w-5" />{t.tours.guiding} : {guiding.tour.title}</span>
          <span className="text-sm text-mist">{t.tours.participants(Object.keys(guiding.participants).length)}</span>
          <span className="text-sm">{t.tours.current} : {stepLabel(guiding.step)}{answers !== undefined && `, ${t.tours.quizAnswers(answers)}`}</span>
          <a href={href('/visites')} className="ms-auto text-sm underline">{t.nav.tours}</a>
        </div>
      </aside>
    );
  }

  const f = following!;
  const quiz = f.step.kind === 'quiz' ? f.step : undefined;
  const mine = quiz ? f.myAnswers[quiz.quizId] : undefined;
  const truth = quiz ? discoveryById(quiz.discoveryId)?.year : undefined;
  return (
    <aside aria-label={t.tours.following} className="border-b border-dashed border-cyan/60 bg-cyan-deep/30" data-testid="tour-banner">
      <div className="wrap flex flex-wrap items-center gap-x-6 gap-y-3 py-3">
        <span className="flex items-center gap-2 font-display text-lg text-cyan"><Compass aria-hidden="true" className="h-5 w-5" />{t.tours.following} : {f.tour.title}</span>
        <span className="text-sm text-mist">{t.tours.guide} : {f.tour.guide.name}</span>
        <span className="text-sm" aria-live="polite" data-testid="tour-step">
          {f.guideAway ? t.tours.guideAway : f.step.kind === 'end' ? t.tours.ended : `${t.tours.current} : ${stepLabel(f.step)}`}
        </span>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.follow} onChange={(e) => rt.tours.setFollow(e.target.checked)} />
          {t.tours.follow}
        </label>
        <button type="button" className="btn btn-ghost !min-h-9 !py-1 !text-base ms-auto" onClick={() => rt.tours.leaveTour()}>{t.tours.leave}</button>
      </div>
      {quiz && !f.guideAway && (
        <fieldset className="wrap pb-4">
          <legend className="font-display text-step-1">{t.tours.quizQuestion(discoveryById(quiz.discoveryId)?.title ?? '')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {quizOptions(quiz.discoveryId).map((y) => (
              <button key={y} type="button" disabled={mine !== undefined} aria-pressed={mine === y}
                className={`btn ${mine === y ? (y === truth ? 'btn-primary' : 'btn-future') + ' disabled:!opacity-100' : 'btn-ghost'} tabular-nums`} onClick={() => rt.tours.answer(quiz.quizId, y)}>
                {y}
              </button>
            ))}
          </div>
          {mine !== undefined && <p className="mt-2 text-sm text-mist" role="status">{t.tours.yourAnswer}{mine === truth ? `. ${t.tours.correct} !` : `. ${t.common.year} : ${truth}.`}</p>}
        </fieldset>
      )}
    </aside>
  );
}
