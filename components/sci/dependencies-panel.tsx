"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Link2, Loader2, Network, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { KeyText } from "@/components/common/key-text";
import { SciStatusChip } from "@/components/common/status-chip";
import { runAction } from "@/components/common/run-action";
import { addDependency, removeDependency } from "@/lib/actions/dependencies";
import { DEPENDENCY_TYPES, type DependencyType, type SciStatus, type SciType } from "@/lib/core/types";
import { SciTypeIcon } from "./sci-type-icon";

export const DEP_TYPE_LABEL: Record<DependencyType, string> = {
  DERIVED_FROM: "derived from",
  IMPLEMENTS: "implements",
  TESTS: "tests",
  USES: "uses",
  DOCUMENTS: "documents",
};

interface DepItem {
  depId: string;
  depType: DependencyType;
  id: string;
  key: string;
  name: string;
  type: SciType;
  status: SciStatus;
}

export function DependenciesPanel({
  projectId,
  sci,
  canManage,
  dependsOn,
  dependents,
  candidates,
  impact,
}: {
  projectId: string;
  sci: { id: string; key: string };
  canManage: boolean;
  dependsOn: DepItem[];
  dependents: DepItem[];
  candidates: { id: string; key: string; name: string; type: SciType }[];
  impact: { total: number; countsByLevel: Record<number, number>; items: { id: string; key: string; name: string; level: number; path: string[] }[] };
}) {
  const [direction, setDirection] = useState<"dependsOn" | "dependent">("dependsOn");
  const [target, setTarget] = useState<string>("");
  const [type, setType] = useState<DependencyType>("USES");
  const [cycle, setCycle] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const add = () =>
    start(async () => {
      setCycle(null);
      const input =
        direction === "dependsOn"
          ? { projectId, fromSciId: sci.id, toSciId: target, type }
          : { projectId, fromSciId: target, toSciId: sci.id, type };
      const res = await addDependency(input);
      if (!res.ok) {
        if (res.code === "CYCLE") setCycle(res.error);
        else toast.error(res.error);
        return;
      }
      toast.success("Dependency added");
      setTarget("");
    });

  const List = ({ items, title, icon: Icon, empty, verb }: { items: DepItem[]; title: string; icon: typeof ArrowUpRight; empty: string; verb: (d: DepItem) => string }) => (
    <section className="cf-card" aria-label={title}>
      <h2 className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-h3">
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" /> {title}
        <span className="font-mono text-small text-muted-foreground tabular">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <p className="px-4 py-5 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((d) => (
            <li key={d.depId} className="flex items-center gap-3 px-4 py-2.5">
              <SciTypeIcon type={d.type} />
              <div className="min-w-0 flex-1">
                <Link href={`/p/${projectId}/items/${d.id}`} className="hover:text-primary-ink">
                  <KeyText>{d.key}</KeyText> <span className="text-muted-foreground">{d.name}</span>
                </Link>
                <p className="text-small text-muted-foreground">{verb(d)}</p>
              </div>
              <SciStatusChip status={d.status} />
              {canManage && (
                <ConfirmDialog
                  title="Remove this dependency?"
                  consequence="Impact analysis will no longer follow this link. You can add it back later."
                  confirmLabel="Remove"
                  destructive
                  onConfirm={async () => !!(await runAction(removeDependency({ projectId, dependencyId: d.depId }), "Dependency removed"))}
                  trigger={
                    <Button variant="ghost" size="icon-sm" aria-label={`Remove dependency with ${d.key}`}>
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

  const levels = Object.keys(impact.countsByLevel).map(Number).sort((a, b) => a - b);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <List
          items={dependsOn}
          title={`${sci.key} depends on`}
          icon={ArrowUpRight}
          empty="This item doesn't depend on anything."
          verb={(d) => `${sci.key} ${DEP_TYPE_LABEL[d.depType]} ${d.key}`}
        />
        <List
          items={dependents}
          title={`Depends on ${sci.key}`}
          icon={ArrowDownRight}
          empty="Nothing depends on this item, so changing it affects nothing directly."
          verb={(d) => `${d.key} ${DEP_TYPE_LABEL[d.depType]} ${sci.key}`}
        />
        {canManage && (
          <section className="cf-card space-y-3 p-4" aria-label="Add dependency">
            <h2 className="flex items-center gap-2 text-h3">
              <Link2 className="size-4 text-muted-foreground" aria-hidden="true" /> Add a dependency
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="dep-direction">Direction</Label>
                <Select value={direction} onValueChange={(v) => setDirection(v as typeof direction)}>
                  <SelectTrigger id="dep-direction" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dependsOn">{sci.key} depends on…</SelectItem>
                    <SelectItem value="dependent">…depends on {sci.key}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dep-target">Item</Label>
                <Select value={target} onValueChange={setTarget}>
                  <SelectTrigger id="dep-target" className="w-full">
                    <SelectValue placeholder="Choose an SCI" />
                  </SelectTrigger>
                  <SelectContent>
                    {candidates.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <span className="font-mono">{c.key}</span> <span className="text-muted-foreground">{c.name}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dep-type">Relationship</Label>
                <Select value={type} onValueChange={(v) => setType(v as DependencyType)}>
                  <SelectTrigger id="dep-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEPENDENCY_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {DEP_TYPE_LABEL[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {cycle && (
              <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-small">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger-ink" aria-hidden="true" />
                <span>
                  <strong>Not added.</strong> <span className="font-mono">{cycle}</span>
                </span>
              </p>
            )}
            <div className="flex justify-end">
              <Button onClick={add} disabled={!target || pending}>
                {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Add dependency
              </Button>
            </div>
          </section>
        )}
      </div>

      <aside className="cf-card h-fit space-y-3 p-4" aria-label="Impact if this item changes">
        <h2 className="text-h3">If {sci.key} changes…</h2>
        {impact.total === 0 ? (
          <p className="text-muted-foreground">No other item is affected.</p>
        ) : (
          <>
            <p>
              <span className="font-heading text-kpi font-bold tabular">{impact.total}</span>{" "}
              <span className="text-muted-foreground">item{impact.total === 1 ? "" : "s"} may be impacted</span>
            </p>
            {levels.map((l) => (
              <div key={l} className="space-y-1">
                <h3 className="text-small font-medium text-muted-foreground">
                  Level {l} · {l === 1 ? "direct" : "indirect"} ({impact.countsByLevel[l]})
                </h3>
                <ul className="space-y-1">
                  {impact.items
                    .filter((i) => i.level === l)
                    .map((i) => (
                      <li key={i.id} className="text-small">
                        <Link href={`/p/${projectId}/items/${i.id}`} className="font-mono hover:text-primary-ink">
                          {i.key}
                        </Link>
                        <span className="block truncate font-mono text-[11px] text-muted-foreground">{i.path.join(" → ")}</span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </>
        )}
        <Button asChild variant="outline" className="w-full">
          <Link href={`/p/${projectId}/graph?simulate=${sci.id}`}>
            <Network /> Simulate on the graph
          </Link>
        </Button>
      </aside>
    </div>
  );
}
