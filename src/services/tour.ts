import { discoveryById } from '../content/discoveries';
import { TourMessageSchema, type Person, type TourInfo, type TourMessage, type TourStep } from '../domain/schemas';
import { createStore } from '../lib/store';
import type { Channel, CollaborationTransport, PeerId } from '../p2p/types';

export interface GuidingState {
  tour: TourInfo;
  step: TourStep;
  seq: number;
  participants: Record<PeerId, Person>;
  /** quizId → peerId → chosen year */
  answers: Record<string, Record<PeerId, number>>;
}

export interface FollowingState {
  tour: TourInfo;
  guidePeer?: PeerId;
  step: TourStep;
  seq: number;
  follow: boolean;
  guideAway: boolean;
  myAnswers: Record<string, number>;
}

export interface TourState {
  guiding?: GuidingState;
  following?: FollowingState;
  available: Record<string, { tour: TourInfo; guidePeer: PeerId; step: TourStep }>;
}

const SESSION_KEY = 'fm2046-tour';

/** Four deterministic answer choices around the real year, identical on every peer. */
export function quizOptions(discoveryId: string): number[] {
  const year = discoveryById(discoveryId)?.year ?? 2026;
  const set = new Set<number>([year]);
  for (const delta of [-4, 3, 9, -9, 6, -2]) {
    if (set.size === 4) break;
    const y = year + delta;
    if (y >= 2006 && y <= 2046) set.add(y);
  }
  return [...set].sort((a, b) => a - b);
}

export function pathForStep(step: TourStep): string | undefined {
  switch (step.kind) {
    case 'room': return `/salles/${step.roomId}`;
    case 'discovery':
    case 'quiz': return `/decouvertes/${step.discoveryId}`;
    default: return undefined;
  }
}

/**
 * TourService: a guide drives a shared visit; participants receive navigation and quiz events over P2P.
 * The guide is the single source of truth for the current step. Step messages are only accepted
 * from the peer that announced the tour. Late joiners and reconnecting peers get the current step on join.
 */
export class TourService {
  readonly state = createStore<TourState>({ available: {} });
  private channel?: Channel<TourMessage>;
  private me?: Person;

  constructor(private readonly navigate: (path: string) => void) {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved) {
      try {
        const s = JSON.parse(saved) as Pick<TourState, 'guiding' | 'following'>;
        this.state.set({ available: {}, guiding: s.guiding, following: s.following && { ...s.following, guidePeer: undefined, guideAway: true } });
      } catch {
        sessionStorage.removeItem(SESSION_KEY);
      }
    }
  }

  setSelf(p: Person) {
    this.me = p;
  }

  attach = (t: CollaborationTransport): (() => void) => {
    const ch = t.channel<TourMessage>({
      name: 'tour', kind: 'json', maxBytes: 4096, rate: { perSecond: 5, burst: 30 },
      parse: (d) => { const r = TourMessageSchema.safeParse(d); return r.success ? r.data : undefined; },
    });
    this.channel = ch;
    const offs = [
      t.onPeerJoin((p) => {
        const g = this.state.get().guiding;
        if (g) ch.sendTo(p, { v: 1, t: 'announce', tour: g.tour, step: g.step, seq: g.seq });
        const f = this.state.get().following;
        if (f && f.guidePeer === undefined && this.me) ch.sendTo(p, { v: 1, t: 'join', tourId: f.tour.id, who: this.me });
      }),
      t.onPeerLeave((p) => this.onPeerLeave(p)),
      ch.onMessage((m, from) => this.onMessage(m, from)),
    ];
    const g = this.state.get().guiding;
    if (g) ch.broadcast({ v: 1, t: 'announce', tour: g.tour, step: g.step, seq: g.seq });
    return () => {
      offs.forEach((o) => o());
      this.channel = undefined;
      this.update((s) => ({ ...s, available: {}, following: s.following && { ...s.following, guidePeer: undefined, guideAway: true } }));
    };
  };

  // ── Guide ──
  start(title: string, guide: Person) {
    const tour: TourInfo = { id: crypto.randomUUID(), title: title.trim().slice(0, 80) || 'Visite guidée', guide, startedAt: Date.now() };
    const step: TourStep = { kind: 'welcome' };
    this.update((s) => ({ ...s, following: undefined, guiding: { tour, step, seq: 0, participants: {}, answers: {} } }));
    this.channel?.broadcast({ v: 1, t: 'announce', tour, step, seq: 0 });
  }

  goTo(step: TourStep) {
    const g = this.state.get().guiding;
    if (!g) return;
    const seq = g.seq + 1;
    this.update((s) => ({ ...s, guiding: { ...g, step, seq } }));
    this.channel?.broadcast({ v: 1, t: 'step', tourId: g.tour.id, step, seq });
    const path = pathForStep(step);
    if (path) this.navigate(path);
  }

  startQuiz(discoveryId: string) {
    this.goTo({ kind: 'quiz', quizId: crypto.randomUUID(), discoveryId });
  }

  end() {
    this.goTo({ kind: 'end' });
    this.update((s) => ({ ...s, guiding: undefined }));
  }

  // ── Participant ──
  join(tourId: string) {
    const a = this.state.get().available[tourId];
    if (!a || !this.me) return;
    this.update((s) => ({ ...s, following: { tour: a.tour, guidePeer: a.guidePeer, step: a.step, seq: 0, follow: true, guideAway: false, myAnswers: {} } }));
    this.channel?.sendTo(a.guidePeer, { v: 1, t: 'join', tourId, who: this.me });
    const path = pathForStep(a.step);
    if (path) this.navigate(path);
  }

  leaveTour() {
    const f = this.state.get().following;
    if (f?.guidePeer) this.channel?.sendTo(f.guidePeer, { v: 1, t: 'leave', tourId: f.tour.id });
    this.update((s) => ({ ...s, following: undefined }));
  }

  setFollow(follow: boolean) {
    this.update((s) => (s.following ? { ...s, following: { ...s.following, follow } } : s));
  }

  answer(quizId: string, choice: number) {
    const f = this.state.get().following;
    if (!f?.guidePeer || f.myAnswers[quizId] !== undefined) return;
    this.channel?.sendTo(f.guidePeer, { v: 1, t: 'answer', tourId: f.tour.id, quizId, choice });
    this.update((s) => (s.following ? { ...s, following: { ...s.following, myAnswers: { ...s.following.myAnswers, [quizId]: choice } } } : s));
  }

  private onMessage(m: TourMessage, from: PeerId) {
    const s = this.state.get();
    switch (m.t) {
      case 'announce': {
        if (m.step.kind === 'end') return;
        this.update((st) => ({ ...st, available: { ...st.available, [m.tour.id]: { tour: m.tour, guidePeer: from, step: m.step } } }));
        const f = s.following;
        // Reconnection: same tour, same declared guide → resume following from the guide's new connection.
        if (f && f.tour.id === m.tour.id && f.tour.guide.key === m.tour.guide.key) {
          this.update((st) => ({ ...st, following: st.following && { ...st.following, guidePeer: from, guideAway: false, step: m.step, seq: m.seq } }));
          if (this.me) this.channel?.sendTo(from, { v: 1, t: 'join', tourId: m.tour.id, who: this.me });
          this.follow(m.step);
        }
        break;
      }
      case 'step': {
        const avail = s.available[m.tourId];
        if (avail && avail.guidePeer === from) {
          this.update((st) => (m.step.kind === 'end'
            ? { ...st, available: Object.fromEntries(Object.entries(st.available).filter(([id]) => id !== m.tourId)) }
            : { ...st, available: { ...st.available, [m.tourId]: { ...avail, step: m.step } } }));
        }
        const f = s.following;
        if (!f || f.tour.id !== m.tourId || f.guidePeer !== from || m.seq <= f.seq) return; // only the guide, only newer steps
        this.update((st) => ({ ...st, following: st.following && { ...st.following, step: m.step, seq: m.seq } }));
        this.follow(m.step);
        break;
      }
      case 'join': {
        const g = s.guiding;
        if (!g || g.tour.id !== m.tourId) return;
        this.update((st) => ({ ...st, guiding: st.guiding && { ...st.guiding, participants: { ...st.guiding.participants, [from]: m.who } } }));
        this.channel?.sendTo(from, { v: 1, t: 'step', tourId: g.tour.id, step: g.step, seq: g.seq });
        break;
      }
      case 'leave': {
        const g = s.guiding;
        if (!g || g.tour.id !== m.tourId) return;
        this.removeParticipant(from);
        break;
      }
      case 'answer': {
        const g = s.guiding;
        if (!g || g.tour.id !== m.tourId || !g.participants[from] || g.answers[m.quizId]?.[from] !== undefined) return;
        this.update((st) => ({
          ...st,
          guiding: st.guiding && { ...st.guiding, answers: { ...st.guiding.answers, [m.quizId]: { ...st.guiding.answers[m.quizId], [from]: m.choice } } },
        }));
        break;
      }
    }
  }

  private follow(step: TourStep) {
    const f = this.state.get().following;
    const path = pathForStep(step);
    if (f?.follow && path) this.navigate(path);
  }

  private onPeerLeave(p: PeerId) {
    this.removeParticipant(p);
    this.update((s) => ({
      ...s,
      available: Object.fromEntries(Object.entries(s.available).filter(([, a]) => a.guidePeer !== p)),
      following: s.following?.guidePeer === p ? { ...s.following, guidePeer: undefined, guideAway: true } : s.following,
    }));
  }

  private removeParticipant(p: PeerId) {
    this.update((s) => {
      if (!s.guiding?.participants[p]) return s;
      const { [p]: _gone, ...rest } = s.guiding.participants;
      void _gone;
      return { ...s, guiding: { ...s.guiding, participants: rest } };
    });
  }

  private update(fn: (s: TourState) => TourState) {
    this.state.set(fn);
    const { guiding, following } = this.state.get();
    if (guiding || following) sessionStorage.setItem(SESSION_KEY, JSON.stringify({ guiding, following }));
    else sessionStorage.removeItem(SESSION_KEY);
  }
}
