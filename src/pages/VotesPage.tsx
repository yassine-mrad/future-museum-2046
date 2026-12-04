import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useRuntime } from '../app/context';
import { DISCOVERIES } from '../content/discoveries';
import { ROOMS, type RoomId } from '../content/rooms';
import { VotingRepository } from '../domain/records';
import { voteId } from '../domain/schemas';
import { t } from '../i18n';
import { href } from '../lib/router';
import { useStore } from '../lib/store';
import { EraTag, PageHeader } from '../ui/primitives';

export default function VotesPage() {
  const rt = useRuntime();
  const { votes } = useStore(rt.records.snapshot);
  const user = useStore(rt.user);
  const [room, setRoom] = useState<RoomId | 'all'>('all');
  const tally = useMemo(() => VotingRepository.tally(votes), [votes]);
  const byRoom = useMemo(() => VotingRepository.byRoom(votes), [votes]);
  const maxRoom = Math.max(1, ...Object.values(byRoom));
  const ranked = useMemo(
    () => DISCOVERIES.filter((d) => room === 'all' || d.room === room)
      .map((d) => ({ d, n: tally.get(d.id) ?? 0 }))
      .sort((a, b) => b.n - a.n || a.d.year - b.d.year),
    [tally, room],
  );
  const maxVotes = Math.max(1, ...ranked.map((r) => r.n));

  return (
    <>
      <PageHeader title={t.votes.title} intro={t.votes.intro}>
        <p className="measure mt-4 border-s-2 border-amber ps-4 text-sm text-mist">{t.votes.honesty}</p>
      </PageHeader>
      <div className="wrap grid gap-14 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="ranking">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="ranking" className="text-step-2">{t.votes.ranking}</h2>
              <p className="text-sm text-mist" data-testid="votes-total">{t.votes.total(votes.length)}</p>
            </div>
            <div className="w-60">
              <label htmlFor="v-room" className="label mb-1.5">{t.timeline.filterCategory}</label>
              <select id="v-room" value={room} onChange={(e) => setRoom(e.target.value as RoomId | 'all')}>
                <option value="all">{t.timeline.allRooms}</option>
                {ROOMS.map((r) => <option key={r.id} value={r.id}>{r.number}. {r.title}</option>)}
              </select>
            </div>
          </div>
          <ol className="mt-6 divide-y divide-line border-y border-line">
            {ranked.map(({ d, n }, i) => {
              const mine = votes.some((v) => v.id === voteId(d.id, user.userKey));
              return (
                <li key={d.id} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-4 py-4">
                  <span className="font-display text-step-1 tabular-nums text-mist">{i + 1}</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <a href={href(`/decouvertes/${d.id}`)} className="font-display text-lg hover:text-amber">{d.title}</a>
                      <EraTag era={d.era} />
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <span aria-hidden="true" className={`h-1.5 rounded-full ${d.era === 'reel' ? 'bg-amber' : 'bg-cyan'}`} style={{ width: `${(n / maxVotes) * 100}%`, minWidth: n ? '0.5rem' : 0 }} />
                      <span className="shrink-0 text-sm tabular-nums text-mist">{t.discovery.votes(n)}</span>
                    </div>
                  </div>
                  <button type="button" disabled={mine} aria-label={`${mine ? t.votes.voted : t.votes.vote} : ${d.title}`}
                    className={mine ? 'btn btn-ghost !min-h-10 !py-1 !text-base' : 'btn btn-primary !min-h-10 !py-1 !text-base'}
                    onClick={() => void rt.voting.vote(d.id, user.userKey)}>
                    {mine && <Check aria-hidden="true" className="h-4 w-4" />}{mine ? t.votes.voted : t.votes.vote}
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
        <section aria-labelledby="by-room" className="h-fit">
          <h2 id="by-room" className="text-step-2">{t.votes.byRoom}</h2>
          <dl className="mt-6 space-y-4">
            {ROOMS.map((r) => (
              <div key={r.id}>
                <dt className="flex justify-between text-sm"><span>{r.number}. {r.title}</span><span className="tabular-nums text-mist">{byRoom[r.id]}</span></dt>
                <dd aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-line">
                  <span className="block h-full rounded-full bg-ivory" style={{ width: `${(byRoom[r.id] / maxRoom) * 100}%` }} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
