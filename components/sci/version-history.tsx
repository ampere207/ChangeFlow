"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Eye, GitCompare, GitBranch, History, Milestone, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { KeyText } from "@/components/common/key-text";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { runAction } from "@/components/common/run-action";
import { restoreSciVersion } from "@/lib/actions/scis";
import { MOTION } from "@/lib/design/tokens";
import { cn } from "@/lib/utils";

export interface HistoryVersion {
  id: string;
  version: string;
  branch: string | null;
  summary: string;
  createdAt: string;
  author: { name: string; avatarColor: string };
  parentId: string | null;
  cr: { id: string; number: number } | null;
  baselines: { id: string; name: string }[];
}

export function VersionHistory({
  projectId,
  sciId,
  base,
  versions,
  canRestore,
  currentVersionId,
}: {
  projectId: string;
  sciId: string;
  base: string;
  versions: HistoryVersion[];
  canRestore: boolean;
  currentVersionId: string | null;
}) {
  return (
    <ol className="cf-card divide-y divide-border" aria-label="Version history">
      {versions.map((v, i) => {
        const label = `v${v.version}`;
        const isCurrent = v.id === currentVersionId;
        return (
          <motion.li
            key={v.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i, 20) * MOTION.stagger, duration: 0.2 }}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
          >
            <div className="flex w-36 shrink-0 items-center gap-2">
              <KeyText className={cn("text-body font-semibold", isCurrent && "text-primary-ink")}>{label}</KeyText>
              {v.branch && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-ai/15 px-1.5 py-0.5 text-[10px] text-ai-ink" title="Variant">
                  <GitBranch className="size-3" aria-hidden="true" />
                  {v.branch}
                </span>
              )}
              {isCurrent && <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] text-primary-ink">current</span>}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate">{v.summary}</p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <UserAvatar name={v.author.name} color={v.author.avatarColor} size={16} /> {v.author.name}
                </span>
                <RelativeTime date={v.createdAt} />
                {v.cr && (
                  <Link href={`/p/${projectId}/changes/${v.cr.id}`} className="font-mono text-primary-ink hover:underline">
                    CR-{String(v.cr.number).padStart(3, "0")}
                  </Link>
                )}
                {v.baselines.map((b) => (
                  <Link key={b.id} href={`/p/${projectId}/baselines/${b.id}`} className="inline-flex items-center gap-1 text-primary-ink hover:underline">
                    <Milestone className="size-3" aria-hidden="true" /> {b.name}
                  </Link>
                ))}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button asChild variant="ghost" size="sm">
                <Link href={`${base}?v=${v.id}`} aria-label={`View ${label}`}>
                  <Eye /> View
                </Link>
              </Button>
              {v.parentId && (
                <Button asChild variant="ghost" size="sm">
                  <Link href={`${base}?tab=compare&from=${v.parentId}&to=${v.id}`} aria-label={`Compare ${label} with its parent`}>
                    <GitCompare /> Diff
                  </Link>
                </Button>
              )}
              {canRestore && !isCurrent && (
                <ConfirmDialog
                  title={`Restore ${label}?`}
                  consequence={`This creates a new version with the content of ${label}. History is kept — nothing is overwritten.`}
                  confirmLabel="Restore as new version"
                  onConfirm={async () => !!(await runAction(restoreSciVersion({ projectId, sciId, versionId: v.id }), `${label} restored as a new version`))}
                  trigger={
                    <Button variant="ghost" size="sm" aria-label={`Restore ${label}`}>
                      <RotateCcw /> Restore
                    </Button>
                  }
                />
              )}
            </div>
          </motion.li>
        );
      })}
      {versions.length === 0 && (
        <li className="flex items-center gap-2 px-4 py-6 text-muted-foreground">
          <History className="size-4" /> No versions yet.
        </li>
      )}
    </ol>
  );
}
