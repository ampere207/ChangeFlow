"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, CircleDashed, Lock, LockOpen, PencilLine, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { runAction } from "@/components/common/run-action";
import { SciTypeIcon } from "@/components/sci/sci-type-icon";
import { checkOutTask, forceReleaseLock, issueEco } from "@/lib/actions/changes";
import type { CrStatus, EcoTaskStatus, SciStatus, SciType } from "@/lib/core/types";
import { EcoForm, type EcoDraft } from "./eco-form";
import { cn } from "@/lib/utils";

interface Task {
  id: string;
  sci: { id: string; key: string; name: string; type: SciType; status: SciStatus; version: string | null };
  lock: { userId: string; name: string; at: string } | null;
  assignee: { id: string; name: string; avatarColor: string };
  description: string;
  dueDate: string;
  status: EcoTaskStatus;
  newVersion: { version: string } | null;
}

/** Lock icon closes with a small spring on check-out and opens on check-in (spec §9). */
function LockState({ status }: { status: EcoTaskStatus }) {
  const Icon = status === "CHECKED_OUT" ? Lock : status === "CHECKED_IN" ? CheckCircle2 : CircleDashed;
  const color = status === "CHECKED_OUT" ? "text-warning-ink" : status === "CHECKED_IN" ? "text-primary-ink" : "text-muted-foreground";
  const label = status === "CHECKED_OUT" ? "Checked out" : status === "CHECKED_IN" ? "Checked in" : "To do";
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-small", color)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={status} initial={{ scale: 0.4, rotate: -30, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 18 }}>
          <Icon className="size-4" aria-hidden="true" />
        </motion.span>
      </AnimatePresence>
      {label}
    </span>
  );
}

export function WorkPanel({
  projectId,
  crId,
  crKey,
  status,
  currentUserId,
  isAdmin,
  canIssueEco,
  ecoDraft,
  eco,
}: {
  projectId: string;
  crId: string;
  crKey: string;
  status: CrStatus;
  currentUserId: string;
  isAdmin: boolean;
  canIssueEco: boolean;
  ecoDraft: EcoDraft;
  eco: { issuedBy: string; createdAt: string; tasks: Task[] } | null;
}) {
  const router = useRouter();

  if (!eco) {
    if (status === "APPROVED" && canIssueEco) {
      return (
        <section className="cf-card space-y-4 p-5" aria-label="Issue ECO">
          <div>
            <h2 className="text-h3">Issue the Engineering Change Order</h2>
            <p className="text-small text-muted-foreground">{crKey} is approved. Assign each affected item to a developer.</p>
          </div>
          <EcoForm
            draft={ecoDraft}
            submitLabel="Issue ECO"
            onSubmit={async (tasks) => {
              const ok = await runAction(issueEco({ projectId, crId, tasks }), "ECO issued — work can start");
              if (ok) router.refresh();
              return !!ok;
            }}
          />
        </section>
      );
    }
    return <p className="cf-card p-5 text-muted-foreground">{status === "APPROVED" ? "Approved — waiting for the CCA to issue the ECO." : "No ECO yet. It is issued when the CCA approves the change."}</p>;
  }

  const done = eco.tasks.filter((t) => t.status === "CHECKED_IN").length;
  return (
    <section className="cf-card overflow-hidden" aria-label="ECO tasks">
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3">
        <h2 className="text-h3">Engineering Change Order</h2>
        <span className="text-small text-muted-foreground">
          issued by {eco.issuedBy} · <RelativeTime date={eco.createdAt} />
        </span>
        <div className="ml-auto flex items-center gap-2 text-small">
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
            <motion.div className="h-full bg-primary" initial={{ width: 0 }} animate={{ width: `${(done / eco.tasks.length) * 100}%` }} transition={{ duration: 0.5 }} />
          </div>
          <span className="tabular">
            {done}/{eco.tasks.length} checked in
          </span>
        </div>
      </div>
      <ul className="divide-y divide-border">
        {eco.tasks.map((t) => {
          const mine = t.assignee.id === currentUserId;
          const overdue = t.status !== "CHECKED_IN" && new Date(t.dueDate).getTime() < Date.now();
          return (
            <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <div className="flex min-w-60 flex-1 items-start gap-2.5">
                <SciTypeIcon type={t.sci.type} />
                <div className="min-w-0">
                  <Link href={`/p/${projectId}/items/${t.sci.id}`} className="hover:text-primary-ink">
                    <span className="font-mono">{t.sci.key}</span> <span className="text-muted-foreground">{t.sci.name}</span>
                  </Link>
                  <p className="text-small">{t.description}</p>
                  {t.lock && (
                    <p className="text-small text-warning-ink">
                      Locked by {t.lock.name} since <RelativeTime date={t.lock.at} />
                    </p>
                  )}
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-small text-muted-foreground">
                <UserAvatar name={t.assignee.name} color={t.assignee.avatarColor} size={20} /> {t.assignee.name}
                {mine && <span className="text-primary-ink">(you)</span>}
              </span>
              <span className={cn("text-small tabular", overdue ? "font-medium text-danger-ink" : "text-muted-foreground")}>
                due {new Date(t.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                {overdue && " · overdue"}
              </span>
              <LockState status={t.status} />
              {t.newVersion && (
                <motion.span
                  initial={{ rotateX: 90, opacity: 0 }}
                  animate={{ rotateX: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  className="rounded-md bg-primary/15 px-2 py-0.5 font-mono text-small text-primary-ink"
                >
                  → v{t.newVersion.version}
                </motion.span>
              )}
              <div className="flex gap-1.5">
                {mine && t.status === "TODO" && status === "IN_PROGRESS" && (
                  <ConfirmDialog
                    title={`Check out ${t.sci.key}?`}
                    consequence={`${t.sci.key} locks to you until you check it in. Nobody else can change it in the meantime.`}
                    confirmLabel="Check out"
                    onConfirm={async () => {
                      const ok = await runAction(checkOutTask({ projectId, taskId: t.id }));
                      if (ok) {
                        toast.success(`${t.sci.key} is checked out to you`);
                        router.push(`/p/${projectId}/changes/${crId}/work/${t.id}`);
                      }
                      return !!ok;
                    }}
                    trigger={
                      <Button size="sm">
                        <Lock /> Check out
                      </Button>
                    }
                  />
                )}
                {t.status === "CHECKED_OUT" && t.lock?.userId === currentUserId && (
                  <Button asChild size="sm">
                    <Link href={`/p/${projectId}/changes/${crId}/work/${t.id}`}>
                      <PencilLine /> Open editor
                    </Link>
                  </Button>
                )}
                {isAdmin && t.lock && (
                  <ConfirmDialog
                    title={`Force-release ${t.sci.key}?`}
                    consequence={`${t.lock.name}'s unsaved working copy is discarded and the task returns to “to do”. This is logged.`}
                    confirmLabel="Force release"
                    destructive
                    onConfirm={async () => !!(await runAction(forceReleaseLock({ projectId, sciId: t.sci.id }), "Lock released"))}
                    trigger={
                      <Button size="sm" variant="ghost">
                        <Unlock /> Force release
                      </Button>
                    }
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {status === "IN_PROGRESS" && done < eco.tasks.length && (
        <p className="flex items-center gap-2 border-t border-border px-5 py-2.5 text-small text-muted-foreground">
          <LockOpen className="size-3.5" aria-hidden="true" /> When every item is checked in, the change moves to technical review automatically.
        </p>
      )}
    </section>
  );
}
