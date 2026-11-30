"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DiffViewer } from "@/components/diff/diff-viewer";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { runAction } from "@/components/common/run-action";
import { reviewChange } from "@/lib/actions/changes";
import type { DiffView } from "@/lib/diff/build";
import type { CrStatus, ReviewVerdict } from "@/lib/core/types";

interface Item {
  sci: { id: string; key: string; name: string };
  fromLabel: string;
  toLabel: string;
  summary: string;
  authorIsMe: boolean;
  diff: DiffView;
  reviews: { id: string; round: number; verdict: ReviewVerdict; comment: string; createdAt: string; reviewer: { name: string; avatarColor: string } }[];
}

function ReviewForm({ projectId, crId, sciId, sciKey }: { projectId: string; crId: string; sciId: string; sciKey: string }) {
  const router = useRouter();
  const [comment, setComment] = useState("");
  const [pending, start] = useTransition();
  const send = (verdict: ReviewVerdict) =>
    start(async () => {
      const res = await runAction(reviewChange({ projectId, crId, sciId, verdict, comment }));
      if (!res) return;
      toast.success(
        res.movedTo === "AUDIT" ? "Every item approved — the change moves to configuration audit" : res.movedTo === "IN_PROGRESS" ? "Changes requested — sent back to the developer" : `${sciKey} approved`,
      );
      setComment("");
      router.refresh();
    });
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Review comment (required when requesting changes)" aria-label={`Review comment for ${sciKey}`} />
      <div className="flex justify-end gap-2">
        <Button variant="outline" disabled={pending || !comment.trim()} onClick={() => send("CHANGES_REQUESTED")}>
          <XCircle /> Request changes
        </Button>
        <Button disabled={pending} onClick={() => send("APPROVED")}>
          {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Approve {sciKey}
        </Button>
      </div>
    </div>
  );
}

export function ReviewPanel({
  projectId,
  crId,
  status,
  round,
  canReviewRole,
  items,
}: {
  projectId: string;
  crId: string;
  status: CrStatus;
  round: number;
  canReviewRole: boolean;
  items: Item[];
}) {
  if (items.length === 0) return <p className="cf-card p-5 text-muted-foreground">Nothing to review yet — items appear here once they are checked in.</p>;
  return (
    <div className="space-y-6">
      <p className="text-small text-muted-foreground">
        Review round <span className="font-mono text-foreground">{round}</span>. Every changed item needs an approval in this round before the change moves to audit. Nobody can review their own change.
      </p>
      {items.map((it) => {
        const thisRound = it.reviews.filter((r) => r.round === round);
        const approved = thisRound.some((r) => r.verdict === "APPROVED");
        return (
          <section key={it.sci.id} className="space-y-3" aria-label={`Review ${it.sci.key}`}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-h3">
                <span className="font-mono">{it.sci.key}</span> <span className="text-muted-foreground">{it.sci.name}</span>
              </h2>
              {approved && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-small text-primary">
                  <CheckCircle2 className="size-3.5" /> approved in round {round}
                </span>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="ml-auto">
                    <Button variant="outline" size="sm" disabled className="border-ai/50 text-ai">
                      <Sparkles /> Explain this diff
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>AI diff explainer arrives in Phase 5</TooltipContent>
              </Tooltip>
            </div>
            <p className="text-small text-muted-foreground">“{it.summary}”</p>
            <DiffViewer diff={it.diff} fromLabel={it.fromLabel} toLabel={it.toLabel} />
            {it.reviews.length > 0 && (
              <ol className="space-y-2">
                {it.reviews.map((r) => (
                  <li key={r.id} className="flex gap-2 text-small">
                    {r.verdict === "APPROVED" ? <CheckCircle2 className="mt-0.5 size-4 text-primary" /> : <XCircle className="mt-0.5 size-4 text-danger" />}
                    <div>
                      <span className="font-medium">{r.reviewer.name}</span> {r.verdict === "APPROVED" ? "approved" : "requested changes"} (round {r.round}) ·{" "}
                      <RelativeTime date={r.createdAt} className="text-muted-foreground" />
                      {r.comment && <p className="whitespace-pre-wrap text-muted-foreground">{r.comment}</p>}
                    </div>
                    <UserAvatar name={r.reviewer.name} color={r.reviewer.avatarColor} size={16} className="ml-auto" />
                  </li>
                ))}
              </ol>
            )}
            {status === "IN_REVIEW" && canReviewRole && !approved && (
              it.authorIsMe ? (
                <p className="rounded-lg border border-border px-3 py-2 text-small text-muted-foreground">You authored this version, so someone else must review it.</p>
              ) : (
                <ReviewForm projectId={projectId} crId={crId} sciId={it.sci.id} sciKey={it.sci.key} />
              )
            )}
          </section>
        );
      })}
    </div>
  );
}
