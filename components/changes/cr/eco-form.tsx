"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { SciStatus } from "@/lib/core/types";

export interface EcoDraft {
  affected: { id: string; key: string; name: string; status: SciStatus }[];
  developers: { id: string; name: string }[];
}
export interface EcoTaskDraft {
  sciId: string;
  assigneeId: string;
  description: string;
  dueDate: string;
}

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/** Engineering Change Order form: one task per affected SCI (spec §5.4). */
export function EcoForm({
  draft,
  submitLabel,
  withComment = false,
  onSubmit,
}: {
  draft: EcoDraft;
  submitLabel: string;
  withComment?: boolean;
  onSubmit: (tasks: EcoTaskDraft[], comment: string) => Promise<boolean>;
}) {
  const [rows, setRows] = useState(() =>
    draft.affected.map((a) => ({ ...a, include: a.status !== "DRAFT", assigneeId: draft.developers[0]?.id ?? "", description: "", dueDate: inDays(7) })),
  );
  const [comment, setComment] = useState("");
  const [pending, start] = useTransition();
  const update = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const chosen = rows.filter((r) => r.include);
  const valid = chosen.length > 0 && chosen.every((r) => r.assigneeId && r.description.trim() && r.dueDate);

  if (draft.affected.length === 0) return <p className="text-muted-foreground">The evaluation lists no affected SCIs, so there is nothing to assign.</p>;

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={r.id} className="rounded-lg border border-border p-3">
            <label className="flex items-center gap-2">
              <Checkbox checked={r.include} disabled={r.status === "DRAFT"} onCheckedChange={(c) => update(i, { include: !!c })} />
              <span className="font-mono">{r.key}</span>
              <span className="truncate text-muted-foreground">{r.name}</span>
              {r.status === "DRAFT" && <span className="text-small text-muted-foreground">(draft — edit directly)</span>}
            </label>
            {r.include && (
              <div className="mt-2 grid gap-2 sm:grid-cols-[180px_1fr_150px]">
                <Select value={r.assigneeId} onValueChange={(v) => update(i, { assigneeId: v })}>
                  <SelectTrigger className="w-full" aria-label={`Assignee for ${r.key}`}>
                    <SelectValue placeholder="Developer" />
                  </SelectTrigger>
                  <SelectContent>
                    {draft.developers.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input value={r.description} onChange={(e) => update(i, { description: e.target.value })} placeholder="What must change in this item" aria-label={`Change description for ${r.key}`} />
                <Input type="date" value={r.dueDate} min={inDays(0)} onChange={(e) => update(i, { dueDate: e.target.value })} aria-label={`Due date for ${r.key}`} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {withComment && (
        <div className="space-y-1.5">
          <Label htmlFor="eco-comment">Decision comment</Label>
          <Textarea id="eco-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={2} />
        </div>
      )}
      <div className="flex items-center justify-end gap-3">
        <span className="text-small text-muted-foreground">
          {chosen.length} task{chosen.length === 1 ? "" : "s"}
        </span>
        <Button disabled={!valid || pending} onClick={() => start(async () => void (await onSubmit(chosen.map(({ id, assigneeId, description, dueDate }) => ({ sciId: id, assigneeId, description, dueDate })), comment)))}>
          {pending && <Loader2 className="animate-spin" />} {submitLabel}
        </Button>
      </div>
    </div>
  );
}
