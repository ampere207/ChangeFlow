"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowDown, ArrowUp, Boxes, LayoutGrid, List, Lock, Search, X } from "lucide-react";
import type { SciRow } from "@/lib/queries/scis";
import { SCI_STATUSES, SCI_TYPES, type SciStatus, type SciType } from "@/lib/core/types";
import { SCI_TYPE_META, MOTION } from "@/lib/design/tokens";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/common/empty-state";
import { KeyText } from "@/components/common/key-text";
import { RelativeTime } from "@/components/common/relative-time";
import { SCI_STATUS_META, SciStatusChip } from "@/components/common/status-chip";
import { UserAvatar } from "@/components/common/user-avatar";
import { SciTypeIcon } from "./sci-type-icon";
import { cn } from "@/lib/utils";

type SortKey = "key" | "name" | "status" | "lastChangedAt" | "version";
const VIEW_KEY = "cf.registry.view";

export function SciRegistry({ projectId, scis, mayCreate }: { projectId: string; scis: SciRow[]; mayCreate: boolean }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<SciType | "ALL">("ALL");
  const [status, setStatus] = useState<SciStatus | "ALL">("ALL");
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "key", dir: 1 });
  const [view, setView] = useState<"table" | "cards">("table");

  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY);
      if (v === "cards" || v === "table") setView(v);
    } catch {}
  }, []);
  const changeView = (v: "table" | "cards") => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  };

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = scis.filter(
      (s) =>
        (type === "ALL" || s.type === type) &&
        (status === "ALL" || s.status === status) &&
        (!tag || s.tags.includes(tag)) &&
        (!needle || `${s.key} ${s.name} ${s.description} ${s.tags.join(" ")}`.toLowerCase().includes(needle)),
    );
    const val = (s: SciRow) =>
      sort.key === "version" ? (s.version ?? "0.0").split(".").map((n) => n.padStart(5, "0")).join(".") : String(s[sort.key] ?? "");
    return filtered.sort((a, b) => val(a).localeCompare(val(b)) * sort.dir);
  }, [scis, q, type, status, tag, sort]);

  const filtersActive = q || type !== "ALL" || status !== "ALL" || tag;
  const clear = () => {
    setQ("");
    setType("ALL");
    setStatus("ALL");
    setTag(null);
  };

  if (scis.length === 0) {
    return (
      <EmptyState
        icon={Boxes}
        title={mayCreate ? "Register your first SCI to put it under configuration control." : "No configuration items yet. Developers register them."}
        action={
          mayCreate && (
            <Button asChild>
              <Link href={`/p/${projectId}/items/new`}>Register your first SCI</Link>
            </Button>
          )
        }
      />
    );
  }

  const SortHead = ({ k, children, className }: { k: SortKey; children: React.ReactNode; className?: string }) => (
    <TableHead className={className} aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? ((-s.dir) as 1 | -1) : 1 }))}
      >
        {children}
        {sort.key === k && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </TableHead>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search key, name, tag…" className="pl-8" aria-label="Search configuration items" />
        </div>
        <Select value={type} onValueChange={(v) => setType(v as SciType | "ALL")}>
          <SelectTrigger className="w-40" aria-label="Filter by type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All types</SelectItem>
            {SCI_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {SCI_TYPE_META[t].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as SciStatus | "ALL")}>
          <SelectTrigger className="w-40" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            {SCI_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {SCI_STATUS_META[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {tag && (
          <Button variant="secondary" size="sm" onClick={() => setTag(null)} aria-label={`Remove tag filter ${tag}`}>
            #{tag} <X />
          </Button>
        )}
        {filtersActive && (
          <Button variant="ghost" size="sm" onClick={clear}>
            Clear filters
          </Button>
        )}
        <div className="ml-auto flex rounded-lg border border-border p-0.5" role="group" aria-label="View">
          <Button variant={view === "table" ? "secondary" : "ghost"} size="icon-sm" onClick={() => changeView("table")} aria-pressed={view === "table"} aria-label="Table view">
            <List />
          </Button>
          <Button variant={view === "cards" ? "secondary" : "ghost"} size="icon-sm" onClick={() => changeView("cards")} aria-pressed={view === "cards"} aria-label="Card view">
            <LayoutGrid />
          </Button>
        </div>
      </div>

      <p className="text-small text-muted-foreground" aria-live="polite">
        {rows.length} of {scis.length} items
      </p>

      {rows.length === 0 ? (
        <EmptyState icon={Search} title="No items match these filters." action={<Button variant="outline" onClick={clear}>Clear filters</Button>} />
      ) : view === "table" ? (
        <div className="cf-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <SortHead k="key" className="pl-4">
                  Key
                </SortHead>
                <SortHead k="name">Name</SortHead>
                <SortHead k="status">Status</SortHead>
                <SortHead k="version">Version</SortHead>
                <TableHead>Owner</TableHead>
                <SortHead k="lastChangedAt" className="pr-4">
                  Last changed
                </SortHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s, i) => (
                <motion.tr
                  key={s.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i, 20) * MOTION.stagger, duration: 0.2 }}
                  className="group border-b border-border last:border-0 hover:bg-surface-2/60"
                >
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-2.5">
                      <SciTypeIcon type={s.type} />
                      <Link href={`/p/${projectId}/items/${s.id}`} className="font-medium hover:text-primary-ink">
                        <KeyText>{s.key}</KeyText>
                      </Link>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-80">
                    <Link href={`/p/${projectId}/items/${s.id}`} className="block truncate hover:text-primary-ink">
                      {s.name}
                    </Link>
                    {s.tags.length > 0 && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {s.tags.map((t) => (
                          <button key={t} type="button" onClick={() => setTag(t)} className="text-[11px] text-muted-foreground hover:text-primary-ink">
                            #{t}
                          </button>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col items-start gap-0.5">
                      <SciStatusChip status={s.status} />
                      {s.checkedOutBy && (
                        <span className="text-[11px] text-warning-ink">
                          Locked by {s.checkedOutBy.name} since <RelativeTime date={s.checkedOutBy.at} />
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <KeyText className="text-muted-foreground">{s.version ? `v${s.version}` : "—"}</KeyText>
                    <span className="ml-1.5 text-[11px] text-muted-foreground tabular">({s.versionCount})</span>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-2">
                      <UserAvatar name={s.owner.name} color={s.owner.avatarColor} size={22} />
                      <span className="text-muted-foreground">{s.owner.name}</span>
                    </span>
                  </TableCell>
                  <TableCell className="pr-4 text-muted-foreground">
                    <RelativeTime date={s.lastChangedAt} />
                  </TableCell>
                </motion.tr>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((s, i) => (
            <motion.li
              key={s.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i, 20) * MOTION.stagger, duration: 0.22 }}
            >
              <Link
                href={`/p/${projectId}/items/${s.id}`}
                className="cf-card group flex h-full flex-col gap-3 p-4 transition-colors hover:border-primary/50"
                style={{ borderLeft: `3px solid ${SCI_TYPE_META[s.type].color}` }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <SciTypeIcon type={s.type} />
                    <div className="min-w-0">
                      <KeyText className="block text-small text-muted-foreground">{s.key}</KeyText>
                      <span className="block truncate font-medium group-hover:text-primary-ink">{s.name}</span>
                    </div>
                  </div>
                  {(s.status === "BASELINED" || s.status === "CHECKED_OUT") && <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="Read-only" />}
                </div>
                <p className="line-clamp-2 text-small text-muted-foreground">{s.description || "No description."}</p>
                <div className={cn("mt-auto flex items-center justify-between gap-2 text-small")}>
                  <SciStatusChip status={s.status} />
                  <KeyText className="text-muted-foreground">{s.version ? `v${s.version}` : ""}</KeyText>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <UserAvatar name={s.owner.name} color={s.owner.avatarColor} size={18} /> {s.owner.name}
                  </span>
                  <RelativeTime date={s.lastChangedAt} />
                </div>
              </Link>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}
