"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { TRANSITIONS, type TransitionId } from "@/lib/core/workflow";
import { isDialogTransition, TRANSITION_TAB, TransitionDialog, type DialogTransition } from "../transition-dialog";

/** Buttons for every transition this user may perform right now. */
export function CrActionBar({ projectId, crId, crKey, allowed }: { projectId: string; crId: string; crKey: string; allowed: TransitionId[] }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogTransition | null>(null);
  if (allowed.length === 0) return null;
  const primary = allowed.filter((t) => t !== "WITHDRAW");
  return (
    <div className="flex flex-wrap gap-2">
      {primary.map((t) =>
        isDialogTransition(t) ? (
          <Button key={t} variant={t === "REJECT" ? "destructive" : t === "DEFER" ? "outline" : "default"} onClick={() => setDialog(t)}>
            {TRANSITIONS[t].label}
          </Button>
        ) : (
          <Button key={t} asChild variant={t === "REQUEST_CHANGES" || t === "FAIL_AUDIT" ? "outline" : "default"}>
            <Link href={`/p/${projectId}/changes/${crId}?tab=${TRANSITION_TAB[t]}`} scroll={false}>
              {TRANSITIONS[t].label}
            </Link>
          </Button>
        ),
      )}
      {allowed.includes("WITHDRAW") && (
        <Button variant="ghost" onClick={() => setDialog("WITHDRAW")}>
          Withdraw
        </Button>
      )}
      <TransitionDialog
        projectId={projectId}
        crId={crId}
        crKey={crKey}
        transition={dialog}
        open={!!dialog}
        onOpenChange={(o) => !o && setDialog(null)}
        onDone={() => router.refresh()}
      />
    </div>
  );
}
