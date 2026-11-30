"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, Gavel, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { runAction } from "@/components/common/run-action";
import { decideChangeRequest } from "@/lib/actions/changes";
import type { CrStatus, DecisionKind } from "@/lib/core/types";
import type { TransitionId } from "@/lib/core/workflow";
import { TransitionDialog, type DialogTransition } from "../transition-dialog";
import { EcoForm, type EcoDraft } from "./eco-form";

const DECISION_META: Record<DecisionKind, { label: string; icon: typeof Gavel; color: string }> = {
  APPROVE: { label: "Approved", icon: CheckCircle2, color: "#12B886" },
  REJECT: { label: "Rejected", icon: XCircle, color: "#F43F5E" },
  DEFER: { label: "Deferred", icon: CalendarClock, color: "#A78BFA" },
  REOPEN: { label: "Reopened", icon: RotateCcw, color: "#F59E0B" },
};

export function DecisionPanel({
  projectId,
  crId,
  crKey,
  status,
  allowed,
  decisions,
  ecoDraft,
}: {
  projectId: string;
  crId: string;
  crKey: string;
  status: CrStatus;
  allowed: TransitionId[];
  decisions: { id: string; decision: DecisionKind; comment: string; revisitDate: string | null; createdAt: string; decider: { name: string; avatarColor: string } }[];
  ecoDraft: EcoDraft;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogTransition | null>(null);
  const canDecide = status === "PENDING_DECISION" && allowed.includes("APPROVE");

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        {canDecide && (
          <section className="cf-card space-y-4 p-5" aria-label="Approve and issue ECO">
            <div>
              <h2 className="text-h3">Approve &amp; issue ECO</h2>
              <p className="text-small text-muted-foreground">Approve the change and assign the work in one step. Each task names the developer who may check that item out.</p>
            </div>
            <EcoForm
              draft={ecoDraft}
              withComment
              submitLabel="Approve & issue ECO"
              onSubmit={async (tasks, comment) => {
                const ok = await runAction(decideChangeRequest({ projectId, crId, decision: "APPROVE", comment, ecoTasks: tasks }));
                if (ok) {
                  toast.success(`${crKey} approved — ECO issued`);
                  router.push(`/p/${projectId}/changes/${crId}?tab=work`);
                }
                return !!ok;
              }}
            />
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              <Button variant="outline" onClick={() => setDialog("APPROVE")}>
                Approve only (ECO later)
              </Button>
              <Button variant="outline" onClick={() => setDialog("DEFER")}>
                Defer
              </Button>
              <Button variant="destructive" onClick={() => setDialog("REJECT")}>
                Reject
              </Button>
            </div>
          </section>
        )}
        {status === "DEFERRED" && allowed.includes("REOPEN") && (
          <section className="cf-card flex items-center justify-between gap-3 p-5">
            <p className="text-muted-foreground">Deferred. Reopen it when it&apos;s time to decide again.</p>
            <Button onClick={() => setDialog("REOPEN")}>Reopen for decision</Button>
          </section>
        )}
        {!canDecide && status === "PENDING_DECISION" && <p className="cf-card p-5 text-muted-foreground">Waiting for the Change Control Authority.</p>}
        {["SUBMITTED", "UNDER_EVALUATION"].includes(status) && <p className="cf-card p-5 text-muted-foreground">The CCA decides once the change report is submitted.</p>}
      </div>

      <section className="cf-card h-fit p-4" aria-label="Decision record">
        <h2 className="mb-3 text-h3">Decision record</h2>
        {decisions.length === 0 ? (
          <p className="text-muted-foreground">No decisions yet.</p>
        ) : (
          <ol className="space-y-3">
            {decisions.map((d) => {
              const m = DECISION_META[d.decision];
              return (
                <li key={d.id} className="flex gap-2.5">
                  <m.icon className="mt-0.5 size-4 shrink-0" style={{ color: m.color }} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-medium" style={{ color: m.color }}>
                      {m.label}
                    </p>
                    {d.comment && <p className="whitespace-pre-wrap">{d.comment}</p>}
                    {d.revisitDate && <p className="text-small text-muted-foreground">Revisit on {new Date(d.revisitDate).toLocaleDateString("en-GB", { dateStyle: "medium" })}</p>}
                    <p className="flex items-center gap-1.5 text-small text-muted-foreground">
                      <UserAvatar name={d.decider.name} color={d.decider.avatarColor} size={14} /> {d.decider.name} · <RelativeTime date={d.createdAt} />
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
      <TransitionDialog projectId={projectId} crId={crId} crKey={crKey} transition={dialog} open={!!dialog} onOpenChange={(o) => !o && setDialog(null)} onDone={() => router.refresh()} />
    </div>
  );
}
