import { Check } from 'lucide-react';
import { useRuntime } from '../app/context';
import { VotingRepository } from '../domain/records';
import { voteId } from '../domain/schemas';
import { t } from '../i18n';
import { useStore } from '../lib/store';

/** Compact vote control for a curated discovery: one vote per local identity, count tallied on read. */
export function VoteButton({ discoveryId, title }: { discoveryId: string; title: string }) {
  const rt = useRuntime();
  const { votes } = useStore(rt.records.snapshot);
  const user = useStore(rt.user);
  const mine = votes.some((v) => v.id === voteId(discoveryId, user.userKey));
  const n = VotingRepository.tally(votes).get(discoveryId) ?? 0;
  return (
    <span className="inline-flex items-center gap-3">
      <button type="button" disabled={mine} aria-label={`${mine ? t.votes.voted : t.votes.vote} : ${title}`}
        className={`btn !min-h-9 !py-1 !text-base ${mine ? 'btn-ghost' : 'btn-primary'}`}
        onClick={() => void rt.voting.vote(discoveryId, user.userKey)}>
        {mine && <Check aria-hidden="true" className="h-4 w-4" />}{mine ? t.votes.voted : t.votes.vote}
      </button>
      <span className="text-sm tabular-nums text-mist">{t.discovery.votes(n)}</span>
    </span>
  );
}
