// Presence and tours over the loopback network (logic only; real WebRTC is covered by tests/e2e/p2p.spec.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import { createGuardedTransport } from '../p2p/guarded-transport';
import { LoopbackNetwork } from '../p2p/loopback';
import { PresenceService } from './presence';
import { quizOptions, TourService } from './tour';

const tick = () => new Promise((r) => setTimeout(r, 30));
const person = (name: string) => ({ key: crypto.randomUUID(), name });
const presence = (p: { key: string; name: string }) => ({ v: 1 as const, userKey: p.key, name: p.name, hue: 200, where: { path: '/', label: 'Accueil' } });

beforeEach(() => sessionStorage.clear());

describe('PresenceService', () => {
  it('is ephemeral: appears on join, disappears on leave, with notices', async () => {
    const net = new LoopbackNetwork();
    const [pa, pb] = [new PresenceService(), new PresenceService()];
    pa.setSelf(presence(person('Ada')));
    pb.setSelf(presence(person('Bao')));
    const ta = createGuardedTransport(net.join('A'));
    pa.attach(ta);
    const tb = createGuardedTransport(net.join('B'));
    pb.attach(tb);
    await tick();
    expect(Object.values(pa.visitors.get()).map((v) => v.name)).toEqual(['Bao']);
    expect(pa.notices.get().at(-1)?.text).toContain('Bao');
    await tb.leave();
    await tick();
    expect(pa.visitors.get()).toEqual({});
    expect(pa.notices.get().at(-1)?.text).toContain('quitté');
  });
});

describe('TourService', () => {
  it('guide drives participants; steps from anyone else are ignored; quiz answers reach the guide', async () => {
    const net = new LoopbackNetwork();
    const navA: string[] = [];
    const navB: string[] = [];
    const navC: string[] = [];
    const guide = new TourService((p) => navA.push(p));
    const follower = new TourService((p) => navB.push(p));
    const intruder = new TourService((p) => navC.push(p));
    const [ada, bao, eve] = [person('Ada'), person('Bao'), person('Eve')];
    guide.setSelf(ada); follower.setSelf(bao); intruder.setSelf(eve);
    const ta = createGuardedTransport(net.join('A'));
    guide.attach(ta);
    follower.attach(createGuardedTransport(net.join('B')));
    const tc = createGuardedTransport(net.join('C'));
    intruder.attach(tc);
    await tick();

    guide.start('Visite test', ada);
    await tick();
    const tourId = guide.state.get().guiding!.tour.id;
    expect(Object.keys(follower.state.get().available)).toEqual([tourId]);
    follower.join(tourId);
    await tick();
    expect(Object.values(guide.state.get().guiding!.participants).map((p) => p.name)).toEqual(['Bao']);

    guide.goTo({ kind: 'room', roomId: 'espace' });
    await tick();
    expect(navB.at(-1)).toBe('/salles/espace');

    // an intruder forges a step for the same tour: ignored (wrong sender)
    tc.sendUnchecked('tour', { v: 1, t: 'step', tourId, step: { kind: 'room', roomId: 'ia' }, seq: 99 });
    await tick();
    expect(navB.at(-1)).toBe('/salles/espace');

    guide.startQuiz('jwst');
    await tick();
    const quiz = follower.state.get().following!.step;
    expect(quiz.kind).toBe('quiz');
    if (quiz.kind !== 'quiz') return;
    follower.answer(quiz.quizId, 2021);
    follower.answer(quiz.quizId, 2030); // second answer ignored
    await tick();
    expect(Object.values(guide.state.get().guiding!.answers[quiz.quizId]!)).toEqual([2021]);

    guide.end();
    await tick();
    expect(follower.state.get().following?.step.kind).toBe('end');
  });

  it('quiz options are deterministic, contain the right year and stay in 2006–2046', () => {
    expect(quizOptions('jwst')).toEqual(quizOptions('jwst'));
    for (const id of ['vaccin-hpv', 'jwst', 'musee-2046']) {
      const o = quizOptions(id);
      expect(o).toHaveLength(4);
      expect(o.every((y) => y >= 2006 && y <= 2046)).toBe(true);
    }
    expect(quizOptions('vaccin-hpv')).toContain(2006);
  });
});
