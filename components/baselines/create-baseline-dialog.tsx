"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Lock, Milestone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SciStatusChip } from "@/components/common/status-chip";
import { SciTypeIcon } from "@/components/sci/sci-type-icon";
import { runAction } from "@/components/common/run-action";
import { createBaseline } from "@/lib/actions/baselines";
import { nextMajor } from "@/lib/core/versioning";
import type { SciStatus, SciType } from "@/lib/core/types";

interface Item {
  id: string;
  key: string;
  name: string;
  type: SciType;
  status: SciStatus;
  version: string | null;
  eligible: boolean;
}

export function CreateBaselineDialog({ projectId, scis }: { projectId: string; scis: Item[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"pick" | "confirm">("pick");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [bump, setBump] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const eligible = useMemo(() => scis.filter((s) => s.eligible), [scis]);
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const submit = () =>
    start(async () => {
      const data = await runAction(createBaseline({ projectId, name, description, sciIds: picked, bumpMajorSciIds: bump }));
      if (data) {
        toast.success(`Baseline "${name}" created`);
        setOpen(false);
        router.push(`/p/${projectId}/baselines/${data.id}`);
      }
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setStep("pick");
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Milestone aria-hidden="true" /> Create baseline
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        {step === "pick" ? (
          <>
            <DialogHeader>
              <DialogTitle>Create baseline</DialogTitle>
              <DialogDescription>Only reviewed items can be frozen — drafts and checked-out items are disabled.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bl-name">Name</Label>
                <Input id="bl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Release 1.1" maxLength={80} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bl-desc">Description</Label>
                <Textarea id="bl-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={1} maxLength={1000} />
              </div>
            </div>
            <div className="flex items-center justify-between text-small">
              <span className="text-muted-foreground">
                {picked.length} of {eligible.length} eligible selected
              </span>
              <Button variant="ghost" size="sm" onClick={() => setPicked(picked.length === eligible.length ? [] : eligible.map((s) => s.id))}>
                {picked.length === eligible.length ? "Select none" : "Select all eligible"}
              </Button>
            </div>
            <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {scis.map((s) => {
                const on = picked.includes(s.id);
                return (
                  <li key={s.id} className={s.eligible ? "" : "opacity-50"}>
                    <div className="flex items-center gap-3 px-3 py-2">
                      <Checkbox
                        id={`bl-${s.id}`}
                        checked={on}
                        disabled={!s.eligible}
                        onCheckedChange={() => {
                          toggle(picked, setPicked, s.id);
                          if (on) setBump(bump.filter((b) => b !== s.id));
                        }}
                      />
                      <label htmlFor={`bl-${s.id}`} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <SciTypeIcon type={s.type} />
                        <span className="font-mono">{s.key}</span>
                        <span className="truncate text-muted-foreground">{s.name}</span>
                      </label>
                      <SciStatusChip status={s.status} />
                      <span className="w-12 text-right font-mono text-small">{s.version ? `v${s.version}` : ""}</span>
                      <label className="flex items-center gap-1.5 text-small text-muted-foreground" title="Bump to the next major version for this release">
                        <Checkbox checked={bump.includes(s.id)} disabled={!on} onCheckedChange={() => toggle(bump, setBump, s.id)} aria-label={`Bump ${s.key} to next major version`} />
                        major
                      </label>
                    </div>
                  </li>
                );
              })}
            </ul>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => setStep("confirm")} disabled={picked.length === 0 || name.trim().length < 3}>
                Review
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Lock className="size-4 text-primary-ink" /> Freeze {picked.length} SCI{picked.length === 1 ? "" : "s"} as “{name}”?
              </DialogTitle>
              <DialogDescription>
                This freezes {picked.length} SCI{picked.length === 1 ? "" : "s"}. Future edits will need a change request. The baseline itself can never be changed.
              </DialogDescription>
            </DialogHeader>
            <ul className="max-h-64 space-y-1 overflow-y-auto text-small">
              {scis
                .filter((s) => picked.includes(s.id))
                .map((s) => (
                  <li key={s.id} className="flex items-center gap-2">
                    <span className="w-28 font-mono">{s.key}</span>
                    <span className="font-mono text-muted-foreground">
                      v{s.version}
                      {bump.includes(s.id) && s.version && <span className="text-primary-ink"> → v{nextMajor(s.version)}</span>}
                    </span>
                  </li>
                ))}
            </ul>
            <DialogFooter>
              <Button variant="outline" onClick={() => setStep("pick")} disabled={pending}>
                Back
              </Button>
              <Button onClick={submit} disabled={pending}>
                {pending && <Loader2 className="animate-spin" />} Create baseline
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
