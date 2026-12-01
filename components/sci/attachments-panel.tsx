"use client";

import { useRef, useTransition } from "react";
import { Download, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { RelativeTime } from "@/components/common/relative-time";
import { runAction } from "@/components/common/run-action";
import { deleteAttachment, uploadCrAttachment, uploadSciAttachment } from "@/lib/actions/attachments";

const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`);

export function AttachmentsPanel({
  projectId,
  sciId,
  crId,
  attachments,
  canUpload,
  currentUserId,
  isAdmin,
}: {
  projectId: string;
  /** Exactly one of sciId / crId. */
  sciId?: string;
  crId?: string;
  attachments: { id: string; name: string; size: number; uploadedBy: string; uploadedById: string; createdAt: string }[];
  canUpload: boolean;
  currentUserId: string;
  isAdmin: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const onFile = (file: File | undefined) => {
    if (!file) return;
    start(async () => {
      await runAction(crId ? uploadCrAttachment({ projectId, crId, file }) : uploadSciAttachment({ projectId, sciId: sciId!, file }), `${file.name} attached`);
      if (input.current) input.current.value = "";
    });
  };
  if (!canUpload && attachments.length === 0) return null;
  return (
    <section className="cf-card" aria-label="Attachments">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <Paperclip className="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-h3">Attachments</h2>
        <span className="font-mono text-small text-muted-foreground">{attachments.length}</span>
        {canUpload && (
          <>
            <input ref={input} type="file" className="sr-only" id={`upload-${crId ?? sciId}`} aria-label="Choose a file to attach" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button variant="outline" size="sm" className="ml-auto" disabled={pending} onClick={() => input.current?.click()}>
              {pending ? <Loader2 className="animate-spin" /> : <Upload />} Upload file
            </Button>
          </>
        )}
      </div>
      {attachments.length === 0 ? (
        <p className="px-4 py-4 text-small text-muted-foreground">No files yet. Attach diagrams, exports or supporting documents (up to 10 MB).</p>
      ) : (
        <ul className="divide-y divide-border">
          {attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-4 py-2">
              <a href={`/api/files/${a.id}`} className="flex min-w-0 flex-1 items-center gap-2 hover:text-primary-ink">
                <Download className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{a.name}</span>
              </a>
              <span className="font-mono text-small text-muted-foreground tabular">{fmtSize(a.size)}</span>
              <span className="text-small text-muted-foreground">
                {a.uploadedBy} · <RelativeTime date={a.createdAt} />
              </span>
              {(a.uploadedById === currentUserId || isAdmin) && (
                <ConfirmDialog
                  title={`Delete ${a.name}?`}
                  consequence="The file is removed for everyone. This can't be undone."
                  confirmLabel="Delete file"
                  destructive
                  onConfirm={async () => !!(await runAction(deleteAttachment({ projectId, attachmentId: a.id }), "File deleted"))}
                  trigger={
                    <Button variant="ghost" size="icon-sm" aria-label={`Delete ${a.name}`}>
                      <Trash2 />
                    </Button>
                  }
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
