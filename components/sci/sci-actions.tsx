"use client";

import Link from "next/link";
import { Pencil, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { runAction } from "@/components/common/run-action";
import { requestSciReview } from "@/lib/actions/scis";

export function SciActions({
  projectId,
  sciId,
  sciKey,
  canEdit,
  canRequestReview,
}: {
  projectId: string;
  sciId: string;
  sciKey: string;
  canEdit: boolean;
  canRequestReview: boolean;
}) {
  if (!canEdit && !canRequestReview) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {canEdit && (
        <Button asChild variant="outline">
          <Link href={`/p/${projectId}/items/${sciId}/edit`}>
            <Pencil aria-hidden="true" /> Edit draft
          </Link>
        </Button>
      )}
      {canRequestReview && (
        <ConfirmDialog
          title={`Send ${sciKey} for review?`}
          consequence={`${sciKey} becomes “Under review”: direct edits close and it can be frozen in a baseline. After that, changes need an approved change request.`}
          confirmLabel="Send for review"
          onConfirm={async () => !!(await runAction(requestSciReview({ projectId, sciId }), `${sciKey} sent for review`))}
          trigger={
            <Button>
              <Send aria-hidden="true" /> Request review
            </Button>
          }
        />
      )}
    </div>
  );
}
