import { HandHeart, Lightbulb, Sparkles, Sprout } from 'lucide-react';
import { useRuntime } from '../app/context';
import { CapsuleRepository } from '../domain/records';
import { REACTION_TYPES, reactionId, type ReactionType } from '../domain/schemas';
import { t } from '../i18n';
import { useStore } from '../lib/store';

const ICON: Record<ReactionType, typeof Sprout> = { espoir: Sprout, inspirant: Lightbulb, solidaire: HandHeart, merci: Sparkles };

/** One reaction of each type per local identity, on a capsule or a community exhibition (any UUID target). */
export function Reactions({ targetId }: { targetId: string }) {
  const rt = useRuntime();
  const { reactions } = useStore(rt.records.snapshot);
  const user = useStore(rt.user);
  const counts = CapsuleRepository.reactionCounts(reactions, targetId);
  return (
    <>
      {REACTION_TYPES.map((r) => {
        const Icon = ICON[r];
        const mine = reactions.some((x) => x.id === reactionId(targetId, r, user.userKey));
        const n = counts[r] ?? 0;
        return (
          <button key={r} type="button" disabled={mine} aria-pressed={mine}
            aria-label={t.capsules.reactLabel(t.capsules.reactions[r], n)}
            onClick={() => void rt.capsules.react(targetId, r, user.userKey)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-sm border px-2.5 text-sm ${mine ? 'border-amber text-amber' : 'border-line text-mist hover:border-ivory hover:text-ivory'}`}>
            <Icon aria-hidden="true" className="h-4 w-4" />{n > 0 && <span className="tabular-nums">{n}</span>}
          </button>
        );
      })}
    </>
  );
}
