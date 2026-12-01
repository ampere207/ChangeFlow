"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { runAction } from "@/components/common/run-action";
import { DuplicateCheck } from "@/components/ai/duplicate-check";
import { SciTypeIcon } from "@/components/sci/sci-type-icon";
import { submitChangeRequest } from "@/lib/actions/changes";
import { CHANGE_TYPES, formatCrNumber, PRIORITIES, type ChangeType, type Priority, type SciType } from "@/lib/core/types";
import { CHANGE_TYPE_META, PRIORITY_META } from "./meta";
import { cn } from "@/lib/utils";

function Radio<T extends string>({ name, value, options, onChange, render }: { name: string; value: T; options: readonly T[]; onChange: (v: T) => void; render: (v: T) => React.ReactNode }) {
  return (
    <div role="radiogroup" aria-label={name} className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === o}
          key={o}
          onClick={() => onChange(o)}
          className={cn("rounded-lg border px-3 py-2 text-left transition-colors", value === o ? "border-primary bg-primary/10" : "border-border hover:bg-surface-2")}
        >
          {render(o)}
        </button>
      ))}
    </div>
  );
}
export function NewChangeForm({ projectId, scis }: { projectId: string; scis: { id: string; key: string; name: string; type: SciType }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [reason, setReason] = useState("");
  const [type, setType] = useState<ChangeType>("PERFECTIVE");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [related, setRelated] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => scis.filter((s) => `${s.key} ${s.name}`.toLowerCase().includes(filter.toLowerCase())), [scis, filter]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const data = await runAction(submitChangeRequest({ projectId, title, description, reason, type, priority, relatedSciIds: related }));
      if (data) {
        toast.success(`${formatCrNumber(data.number)} submitted`);
        router.push(`/p/${projectId}/changes/${data.id}`);
      }
    });
  };

  return (
    <form onSubmit={submit} className="cf-card space-y-5 p-6">
      <div className="space-y-1.5">
        <Label htmlFor="cr-title">Title</Label>
        <Input id="cr-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder="e.g. Add waitlist when an event is full" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cr-description">Description</Label>
        <Textarea id="cr-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} placeholder="What should change? Include steps to reproduce for a bug." />
      </div>
      <DuplicateCheck projectId={projectId} title={title} description={description} />
      <div className="space-y-1.5">
        <Label htmlFor="cr-reason">Reason / justification</Label>
        <Textarea id="cr-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Why is it needed? Who benefits?" />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-1.5">
          <span className="text-sm font-medium">Type</span>
          <Radio
            name="Change type"
            value={type}
            options={CHANGE_TYPES}
            onChange={setType}
            render={(t) => (
              <>
                <span className="block font-medium">{CHANGE_TYPE_META[t].label}</span>
                <span className="block text-small text-muted-foreground">{CHANGE_TYPE_META[t].hint}</span>
              </>
            )}
          />
        </div>
        <div className="space-y-1.5">
          <span className="text-sm font-medium">Priority</span>
          <Radio
            name="Priority"
            value={priority}
            options={PRIORITIES}
            onChange={setPriority}
            render={(p) => (
              <span className="flex items-center gap-2 font-medium">
                <span className="size-2 rounded-full" style={{ background: PRIORITY_META[p].color }} /> {PRIORITY_META[p].label}
              </span>
            )}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Related SCIs (your best guess — the evaluator confirms the real impact)</span>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter items" className="pl-8" aria-label="Filter SCIs" />
        </div>
        <ul className="grid max-h-60 gap-1 overflow-y-auto rounded-lg border border-border p-2 sm:grid-cols-2">
          {shown.map((s) => (
            <li key={s.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2">
                <Checkbox checked={related.includes(s.id)} onCheckedChange={(c) => setRelated(c ? [...related, s.id] : related.filter((x) => x !== s.id))} />
                <SciTypeIcon type={s.type} boxed={false} />
                <span className="font-mono text-small">{s.key}</span>
                <span className="truncate text-small text-muted-foreground">{s.name}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Submit change request
        </Button>
      </div>
    </form>
  );
}
