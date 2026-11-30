"use client";

import { useEffect, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { runAction } from "@/components/common/run-action";
import { decideChangeRequest, startEvaluation, withdrawChangeRequest } from "@/lib/actions/changes";
import { TRANSITIONS, type TransitionId } from "@/lib/core/workflow";

/** Transitions whose form fits in a dialog. The rest open the matching CR tab. */
export const DIALOG_TRANSITIONS = ["START_EVALUATION", "APPROVE", "REJECT", "DEFER", "REOPEN", "WITHDRAW"] as const satisfies readonly TransitionId[];
export type DialogTransition = (typeof DIALOG_TRANSITIONS)[number];
export const isDialogTransition = (t: TransitionId): t is DialogTransition => (DIALOG_TRANSITIONS as readonly string[]).includes(t);

/** CR page tab where a complex transition's form lives. */
export const TRANSITION_TAB: Partial<Record<TransitionId, string>> = {
  SUBMIT_EVALUATION: "evaluation",
  ISSUE_ECO: "work",
  APPROVE_REVIEW: "review",
  REQUEST_CHANGES: "review",
  PASS_AUDIT: "audit",
  FAIL_AUDIT: "audit",
};

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

export function TransitionDialog({
  projectId,
  crId,
  crKey,
  transition,
  open,
  onOpenChange,
  onDone,
}: {
  projectId: string;
  crId: string;
  crKey: string;
  transition: DialogTransition | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone?: () => void;
}) {
  const [comment, setComment] = useState("");
  const [revisit, setRevisit] = useState(inDays(30));
  const [pending, start] = useTransition();
  useEffect(() => {
    if (open) {
      setComment("");
      setRevisit(inDays(30));
    }
  }, [open, transition]);
  if (!transition) return null;
  const def = TRANSITIONS[transition];
  const needsReason = transition === "REJECT" || transition === "DEFER";
  const hasComment = transition !== "START_EVALUATION";

  const submit = () =>
    start(async () => {
      let res;
      if (transition === "START_EVALUATION") res = startEvaluation({ projectId, crId });
      else if (transition === "WITHDRAW") res = withdrawChangeRequest({ projectId, crId, comment });
      else
        res = decideChangeRequest({
          projectId,
          crId,
          decision: transition === "APPROVE" ? "APPROVE" : transition === "REJECT" ? "REJECT" : transition === "DEFER" ? "DEFER" : "REOPEN",
          comment,
          revisitDate: transition === "DEFER" ? revisit : null,
        });
      const ok = await runAction(res, `${crKey}: ${def.label.toLowerCase()} done`);
      if (ok) {
        onOpenChange(false);
        onDone?.();
      }
    });

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {def.label} {crKey}?
          </DialogTitle>
          <DialogDescription>{def.consequence}</DialogDescription>
        </DialogHeader>
        {hasComment && (
          <div className="space-y-1.5">
            <Label htmlFor="tr-comment">{needsReason ? "Reason (required)" : "Comment (optional)"}</Label>
            <Textarea id="tr-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={2000} autoFocus />
          </div>
        )}
        {transition === "DEFER" && (
          <div className="space-y-1.5">
            <Label htmlFor="tr-revisit">Revisit on</Label>
            <Input id="tr-revisit" type="date" value={revisit} min={inDays(1)} onChange={(e) => setRevisit(e.target.value)} />
          </div>
        )}
        {transition === "APPROVE" && (
          <p className="text-small text-muted-foreground">To approve and issue the ECO in one step, use “Approve & issue ECO” on the Decision tab.</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={transition === "REJECT" || transition === "WITHDRAW" ? "destructive" : "default"}
            onClick={submit}
            disabled={pending || (needsReason && !comment.trim())}
          >
            {pending && <Loader2 className="animate-spin" />}
            {def.label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
