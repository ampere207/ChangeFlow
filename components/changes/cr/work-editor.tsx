"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check, History, Loader2, Lock, LockOpen, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RelativeTime } from "@/components/common/relative-time";
import { runAction } from "@/components/common/run-action";
import { ContentEditor, editorModeFor } from "@/components/sci/content-editor";
import { checkInTask, saveWorkingCopy } from "@/lib/actions/changes";
import { computeLineDiff } from "@/lib/diff/compute";
import type { SciType } from "@/lib/core/types";

export function WorkEditor({
  projectId,
  taskId,
  back,
  crKey,
  crTitle,
  task,
  sci,
  current,
  nextLabel,
  workingCopy,
  versions,
}: {
  projectId: string;
  taskId: string;
  back: string;
  crKey: string;
  crTitle: string;
  task: { description: string; dueDate: string };
  sci: { key: string; name: string; type: SciType; checkedOutAt: string };
  current: { label: string; content: string };
  nextLabel: string;
  workingCopy: string;
  versions: { id: string; label: string; summary: string; content: string }[];
}) {
  const router = useRouter();
  const [content, setContent] = useState(workingCopy);
  const [saved, setSaved] = useState(workingCopy);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState("");
  const [checkedIn, setCheckedIn] = useState<{ from: string; to: string } | null>(null);
  const [saving, startSave] = useTransition();
  const [pending, start] = useTransition();
  const dirty = content !== saved;
  const stats = useMemo(() => computeLineDiff(current.content, content), [current.content, content]);

  // Autosave the working copy 2s after typing stops (not a version yet — spec §5.4).
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!dirty) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(true), 2000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  function save(quiet = false) {
    const snapshot = content;
    startSave(async () => {
      const res = await saveWorkingCopy({ projectId, taskId, content: snapshot });
      if (res.ok) {
        setSaved(snapshot);
        setSavedAt(res.data.savedAt);
        if (!quiet) toast.success("Working copy saved");
      } else toast.error(res.error);
    });
  }

  const checkIn = () =>
    start(async () => {
      const res = await runAction(checkInTask({ projectId, taskId, changeSummary: summary, content }));
      if (res) {
        setOpen(false);
        setCheckedIn({ from: `v${res.from}`, to: `v${res.version}` });
        setTimeout(() => router.push(back), 1400);
      }
    });

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link href={back} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {crKey} {crTitle}
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-h1">
            <span className="font-mono">{sci.key}</span> {sci.name}
          </h1>
          <p className="flex flex-wrap items-center gap-2 text-small text-muted-foreground">
            <span className="inline-flex items-center gap-1 text-warning-ink">
              <Lock className="size-3.5" /> Checked out to you since <RelativeTime date={sci.checkedOutAt} />
            </span>
            · base {current.label} · will become <span className="font-mono text-primary-ink">{nextLabel}</span>
          </p>
          <p className="text-small">
            <span className="text-muted-foreground">ECO task:</span> {task.description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-small tabular" aria-live="polite">
            <span className="text-primary-ink">+{stats.added}</span> <span className="text-danger-ink">−{stats.removed}</span>
          </span>
          <span className="text-small text-muted-foreground" aria-live="polite">
            {saving ? "Saving…" : dirty ? "Unsaved changes" : savedAt ? "Saved" : "Working copy"}
          </span>
          <Button variant="outline" onClick={() => save()} disabled={!dirty || saving}>
            <Save /> Save working copy
          </Button>
          <Button onClick={() => setOpen(true)} disabled={stats.added + stats.removed === 0}>
            <LockOpen /> Check in
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 text-small">
        <History className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="text-muted-foreground">Restore content from</span>
        <Select
          onValueChange={(id) => {
            const v = versions.find((x) => x.id === id);
            if (v) {
              setContent(v.content);
              toast.info(`Loaded ${v.label} into the working copy — check in to restore it as a new version.`);
            }
          }}
        >
          <SelectTrigger className="w-64" aria-label="Restore content from version">
            <SelectValue placeholder="an earlier version…" />
          </SelectTrigger>
          <SelectContent>
            {versions.map((v) => (
              <SelectItem key={v.id} value={v.id}>
                <span className="font-mono">{v.label}</span> <span className="max-w-40 truncate text-muted-foreground">{v.summary}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ContentEditor value={content} onChange={setContent} mode={editorModeFor(sci.type)} minRows={28} />

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Check in {sci.key}?</DialogTitle>
            <DialogDescription>
              This creates {nextLabel} linked to {crKey} and releases your lock. +{stats.added} / −{stats.removed} lines against {current.label}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="ci-summary">Change summary</Label>
            <Input id="ci-summary" value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What changed" autoFocus maxLength={500} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={checkIn} disabled={pending || summary.trim().length < 3}>
              {pending && <Loader2 className="animate-spin" />} Check in
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AnimatePresence>
        {checkedIn && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-sm" role="status">
            <div className="cf-card flex flex-col items-center gap-3 px-10 py-8 text-center">
              <motion.span initial={{ rotate: -20, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}>
                <LockOpen className="size-8 text-primary-ink" aria-hidden="true" />
              </motion.span>
              <div className="flex items-center gap-2 font-mono text-h2" style={{ perspective: 400 }}>
                <span className="text-muted-foreground">{checkedIn.from}</span>
                <span>→</span>
                <motion.span initial={{ rotateX: 90 }} animate={{ rotateX: 0 }} transition={{ delay: 0.2, type: "spring", stiffness: 300, damping: 16 }} className="text-primary-ink">
                  {checkedIn.to}
                </motion.span>
              </div>
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Check className="size-4 text-primary-ink" /> {sci.key} checked in — lock released
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
