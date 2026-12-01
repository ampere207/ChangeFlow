"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { LayoutGroup, motion } from "motion/react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Boxes, Columns3, List, Search } from "lucide-react";
import type { CrCard } from "@/lib/queries/changes";
import { TRANSITIONS, type TransitionId } from "@/lib/core/workflow";
import { CHANGE_TYPES, formatCrNumber, PRIORITIES, type CrStatus } from "@/lib/core/types";
import { CR_STATUS_META, MOTION } from "@/lib/design/tokens";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { KeyText } from "@/components/common/key-text";
import { RelativeTime } from "@/components/common/relative-time";
import { CrStatusChip } from "@/components/common/status-chip";
import { UserAvatar } from "@/components/common/user-avatar";
import { EmptyState } from "@/components/common/empty-state";
import { BOARD_COLUMNS, CHANGE_TYPE_META, PRIORITY_META } from "./meta";
import { PriorityBadge, TypeBadge } from "./priority-badge";
import { isDialogTransition, TRANSITION_TAB, TransitionDialog, type DialogTransition } from "./transition-dialog";
import { cn } from "@/lib/utils";

const VIEW_KEY = "cf.changes.view";
const ageDays = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));

function CardBody({ cr, lifted = false }: { cr: CrCard; lifted?: boolean }) {
  return (
    <div
      className={cn(
        "cf-card space-y-2 p-3 text-left transition-shadow",
        lifted && "rotate-[1.5deg] shadow-2xl ring-1 ring-primary/40",
      )}
      style={{ borderLeft: `3px solid ${PRIORITY_META[cr.priority].color}` }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-small font-semibold">{formatCrNumber(cr.number)}</span>
        <TypeBadge type={cr.type} />
      </div>
      <p className="line-clamp-2 leading-snug">{cr.title}</p>
      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <UserAvatar name={cr.requester.name} color={cr.requester.avatarColor} size={18} />
        <PriorityBadge priority={cr.priority} />
        <span className="ml-auto inline-flex items-center gap-1 tabular" title="Affected SCIs">
          <Boxes className="size-3" aria-hidden="true" /> {cr.affectedCount}
        </span>
        <span className="tabular" title="Age">
          {ageDays(cr.createdAt)}d
        </span>
      </div>
    </div>
  );
}

function DraggableCard({ cr, projectId, dragging }: { cr: CrCard; projectId: string; dragging: boolean }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: cr.id, data: { cr } });
  const router = useRouter();
  return (
    <motion.li
      layout
      layoutId={cr.id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: dragging ? 0.3 : 1, y: 0 }}
      transition={{ type: "spring", stiffness: 500, damping: 40 }}
    >
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        aria-roledescription="Draggable change request"
        className="cursor-grab touch-none rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
        // Click or Enter opens the CR; a pointer drag starts after 6px, a keyboard drag with Space.
        onClick={() => router.push(`/p/${projectId}/changes/${cr.id}`)}
        onKeyDown={(e) => {
          listeners?.onKeyDown?.(e);
          if (e.key === "Enter") router.push(`/p/${projectId}/changes/${cr.id}`);
        }}
      >
        <CardBody cr={cr} />
      </div>
    </motion.li>
  );
}

function Column({
  status,
  cards,
  projectId,
  activeId,
  validTarget,
  dragging,
}: {
  status: CrStatus;
  cards: CrCard[];
  projectId: string;
  activeId: string | null;
  validTarget: boolean;
  dragging: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = CR_STATUS_META[status];
  return (
    <section
      ref={setNodeRef}
      aria-label={`${meta.label} column, ${cards.length} change requests`}
      className={cn(
        "flex w-72 shrink-0 flex-col rounded-xl border bg-surface-2/40 transition-all duration-200",
        dragging && validTarget && "border-primary/60 bg-primary/5",
        dragging && !validTarget && "opacity-40",
        isOver && validTarget && "ring-2 ring-primary",
        !dragging && "border-border",
      )}
    >
      <header className="flex items-center gap-2 px-3 py-2.5">
        <motion.span className="size-2.5 rounded-full" animate={{ backgroundColor: meta.color }} aria-hidden="true" />
        <h2 className="text-small font-semibold">{meta.label}</h2>
        <span className="ml-auto rounded-full bg-background px-1.5 font-mono text-[11px] text-muted-foreground tabular">{cards.length}</span>
      </header>
      <div className="h-0.5" style={{ background: meta.color, opacity: 0.6 }} aria-hidden="true" />
      <ul className="flex min-h-24 flex-1 flex-col gap-2 p-2">
        {cards.map((cr) => (
          <DraggableCard key={cr.id} cr={cr} projectId={projectId} dragging={activeId === cr.id} />
        ))}
      </ul>
    </section>
  );
}

export function ChangeBoard({ projectId, crs }: { projectId: string; crs: CrCard[] }) {
  const router = useRouter();
  const [view, setView] = useState<"board" | "list">("board");
  const [active, setActive] = useState<CrCard | null>(null);
  const [dialog, setDialog] = useState<{ cr: CrCard; t: DialogTransition } | null>(null);
  const [q, setQ] = useState("");
  const [type, setType] = useState("ALL");
  const [priority, setPriority] = useState("ALL");
  const [status, setStatus] = useState("ALL");

  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY);
      if (v === "board" || v === "list") setView(v);
    } catch {}
  }, []);
  const changeView = (v: "board" | "list") => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // Space picks up / drops; Enter is kept for opening the card.
    useSensor(KeyboardSensor, { keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] } }),
  );
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return crs.filter(
      (c) =>
        (type === "ALL" || c.type === type) &&
        (priority === "ALL" || c.priority === priority) &&
        (status === "ALL" || c.status === status) &&
        (!needle || `${formatCrNumber(c.number)} ${c.title} ${c.requester.name}`.toLowerCase().includes(needle)),
    );
  }, [crs, q, type, priority, status]);

  const validTargets = useMemo(() => new Set(active?.allowed.map((t) => TRANSITIONS[t].to) ?? []), [active]);

  const onDragStart = (e: DragStartEvent) => setActive((e.active.data.current as { cr: CrCard }).cr);
  const onDragEnd = (e: DragEndEvent) => {
    const cr = (e.active.data.current as { cr: CrCard }).cr;
    setActive(null);
    const to = e.over?.id as CrStatus | undefined;
    if (!to || to === cr.status) return;
    const key = formatCrNumber(cr.number);
    const candidates = cr.allowed.filter((t) => TRANSITIONS[t].to === to);
    if (candidates.length === 0) {
      toast.error(`${key} can't move from ${CR_STATUS_META[cr.status].label} to ${CR_STATUS_META[to].label}${cr.allowed.length ? "" : " — you have no actions on it right now"}.`);
      return;
    }
    const t: TransitionId = candidates[0]!;
    if (isDialogTransition(t)) setDialog({ cr, t });
    else {
      toast.info(`Complete “${TRANSITIONS[t].label}” on ${key}'s page.`);
      router.push(`/p/${projectId}/changes/${cr.id}?tab=${TRANSITION_TAB[t] ?? "overview"}`);
    }
  };

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-56 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search CR number, title, requester…" className="pl-8" aria-label="Search change requests" />
      </div>
      <Select value={type} onValueChange={setType}>
        <SelectTrigger className="w-36" aria-label="Filter by type">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All types</SelectItem>
          {CHANGE_TYPES.map((t) => (
            <SelectItem key={t} value={t}>
              {CHANGE_TYPE_META[t].label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={priority} onValueChange={setPriority}>
        <SelectTrigger className="w-36" aria-label="Filter by priority">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All priorities</SelectItem>
          {PRIORITIES.map((p) => (
            <SelectItem key={p} value={p}>
              {PRIORITY_META[p].label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {view === "list" && (
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-44" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            {BOARD_COLUMNS.map((s) => (
              <SelectItem key={s} value={s}>
                {CR_STATUS_META[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <div className="ml-auto flex rounded-lg border border-border p-0.5" role="group" aria-label="View">
        <Button variant={view === "board" ? "secondary" : "ghost"} size="sm" onClick={() => changeView("board")} aria-pressed={view === "board"}>
          <Columns3 /> Board
        </Button>
        <Button variant={view === "list" ? "secondary" : "ghost"} size="sm" onClick={() => changeView("list")} aria-pressed={view === "list"}>
          <List /> List
        </Button>
      </div>
    </div>
  );

  if (crs.length === 0) {
    return (
      <EmptyState
        icon={Columns3}
        title="No change requests yet. Anyone on the project can submit one."
        action={
          <Button asChild>
            <Link href={`/p/${projectId}/changes/new`}>Submit a change request</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {toolbar}
      {view === "board" ? (
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)}>
          <LayoutGroup>
            <div className="-mx-6 flex gap-3 overflow-x-auto px-6 pb-4 lg:-mx-8 lg:px-8">
              {BOARD_COLUMNS.map((s) => (
                <Column
                  key={s}
                  status={s}
                  cards={filtered.filter((c) => c.status === s)}
                  projectId={projectId}
                  activeId={active?.id ?? null}
                  dragging={!!active}
                  validTarget={validTargets.has(s) || active?.status === s}
                />
              ))}
            </div>
          </LayoutGroup>
          <DragOverlay dropAnimation={{ duration: 180 }}>{active && <CardBody cr={active} lifted />}</DragOverlay>
        </DndContext>
      ) : (
        <div className="cf-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">CR</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Requester</TableHead>
                <TableHead className="pr-4">Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c, i) => (
                <motion.tr
                  key={c.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: Math.min(i, 20) * MOTION.stagger }}
                  className="border-b border-border last:border-0 hover:bg-surface-2/60"
                >
                  <TableCell className="pl-4">
                    <Link href={`/p/${projectId}/changes/${c.id}`} className="hover:text-primary-ink">
                      <KeyText>{formatCrNumber(c.number)}</KeyText>
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-96">
                    <Link href={`/p/${projectId}/changes/${c.id}`} className="block truncate hover:text-primary-ink">
                      {c.title}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <CrStatusChip status={c.status} />
                  </TableCell>
                  <TableCell>
                    <TypeBadge type={c.type} />
                  </TableCell>
                  <TableCell>
                    <PriorityBadge priority={c.priority} />
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <UserAvatar name={c.requester.name} color={c.requester.avatarColor} size={20} /> {c.requester.name}
                    </span>
                  </TableCell>
                  <TableCell className="pr-4 text-muted-foreground">
                    <RelativeTime date={c.updatedAt} />
                  </TableCell>
                </motion.tr>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    No change requests match these filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="text-small text-muted-foreground">
        Click a card (or press Enter) to open it. Drag a card to another column to move it — valid columns light up, others dim. With the keyboard: focus a card, press Space, use the arrow keys, then Space to drop.
      </p>
      <TransitionDialog
        projectId={projectId}
        crId={dialog?.cr.id ?? ""}
        crKey={dialog ? formatCrNumber(dialog.cr.number) : ""}
        transition={dialog?.t ?? null}
        open={!!dialog}
        onOpenChange={(o) => !o && setDialog(null)}
      />
    </div>
  );
}
