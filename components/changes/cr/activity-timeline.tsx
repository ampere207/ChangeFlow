import { CheckCircle2, CircleDot, FileCheck2, GitCommitVertical, Lock, LockOpen, MessageSquare, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { EmptyState } from "@/components/common/empty-state";

const ICON: Record<string, typeof CircleDot> = {
  "sci.checked_out": Lock,
  "sci.checked_in": GitCommitVertical,
  "sci.lock_released": LockOpen,
  "cr.commented": MessageSquare,
  "review.approved": CheckCircle2,
  "review.changes_requested": XCircle,
  "cr.closed": ShieldCheck,
  "cr.audit_failed": XCircle,
  "cr.evaluated": FileCheck2,
  "cr.rejected": XCircle,
  "ai.accepted": Sparkles,
};

export function ActivityTimeline({ events }: { events: { id: string; type: string; summary: string; createdAt: string; actor: { name: string; avatarColor: string } }[] }) {
  if (events.length === 0) return <EmptyState icon={CircleDot} title="No activity yet." />;
  return (
    <ol className="cf-card relative space-y-0 p-4" aria-label="Activity">
      {events.map((e) => {
        const Icon = ICON[e.type] ?? CircleDot;
        return (
          <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
            <span className="absolute top-7 bottom-0 left-[13px] w-px bg-border last:hidden" aria-hidden="true" />
            <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2">
              <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p>{e.summary}</p>
              <p className="flex items-center gap-1.5 text-small text-muted-foreground">
                <UserAvatar name={e.actor.name} color={e.actor.avatarColor} size={14} /> {e.actor.name} · <RelativeTime date={e.createdAt} />
                <span className="font-mono text-[10px]">{e.type}</span>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
