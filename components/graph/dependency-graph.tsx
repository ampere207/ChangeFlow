"use client";

import "@xyflow/react/dist/style.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { List, Network, Play, RotateCcw, X, Zap } from "lucide-react";
import type { GraphData } from "@/lib/queries/scis";
import { analyzeImpact, type ImpactResult } from "@/lib/core/impact";
import { layoutGraph } from "@/lib/graph/layout";
import { MOTION, SCI_TYPE_META } from "@/lib/design/tokens";
import { SCI_TYPES, type SciStatus, type SciType } from "@/lib/core/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SCI_STATUS_META } from "@/components/common/status-chip";
import { SciTypeIcon } from "@/components/sci/sci-type-icon";
import { DEP_TYPE_LABEL } from "@/components/sci/dependencies-panel";
import { useFlowColorMode } from "./use-flow-color-mode";
import { cn } from "@/lib/utils";

type NodeState = "idle" | "selected" | "source" | "lit" | "dim";
type SciNodeData = {
  key: string;
  name: string;
  type: SciType;
  status: SciStatus;
  version: string | null;
  state: NodeState;
  level?: number;
};
type SciNode = Node<SciNodeData, "sci">;
const W = 200;
const H = 64;

function SciNodeView({ data }: NodeProps<SciNode>) {
  const color = SCI_TYPE_META[data.type].color;
  const status = SCI_STATUS_META[data.status];
  return (
    <motion.div
      animate={{
        opacity: data.state === "dim" ? 0.35 : 1,
        scale: data.state === "lit" ? 1.04 : 1,
      }}
      transition={{ type: "spring", stiffness: 400, damping: 28 }}
      className={cn(
        "relative rounded-[10px] border bg-card px-3 py-2 shadow-sm",
        data.state === "selected" && "ring-2 ring-primary",
        data.state === "source" && "cf-pulse ring-2 ring-primary",
        data.state === "lit" && "ring-2 ring-warning",
      )}
      style={{ width: W, height: H, borderColor: color, borderLeftWidth: 4 }}
    >
      <Handle type="target" position={Position.Top} className="!opacity-0" />
      <div className="flex items-center gap-1.5">
        <SciTypeIcon type={data.type} boxed={false} className="size-3.5" />
        <span className="font-mono text-[12px] font-semibold">{data.key}</span>
        <span className="ml-auto size-2 rounded-full" style={{ background: status.color }} title={status.label} />
      </div>
      <p className="truncate text-[11px] text-muted-foreground">{data.name}</p>
      <p className="font-mono text-[10px] text-muted-foreground">{data.version ? `v${data.version}` : ""}</p>
      <AnimatePresence>
        {data.state === "lit" && data.level && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            className="absolute -top-2 -right-2 rounded-full bg-warning px-1.5 font-mono text-[10px] font-bold text-[#0D0F12]"
          >
            L{data.level}
          </motion.span>
        )}
      </AnimatePresence>
      <Handle type="source" position={Position.Bottom} className="!opacity-0" />
    </motion.div>
  );
}
const nodeTypes = { sci: SciNodeView };

export function DependencyGraph({ projectId, graph, initialSelection }: { projectId: string; graph: GraphData; initialSelection: string[] }) {
  const colorMode = useFlowColorMode();
  const reduceMotion = useReducedMotion();
  const [selected, setSelected] = useState<string[]>(initialSelection);
  const [depth, setDepth] = useState<string>("all");
  const [result, setResult] = useState<ImpactResult | null>(null);
  const [litLevel, setLitLevel] = useState(0);
  const [asList, setAsList] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

  const positions = useMemo(
    () =>
      layoutGraph(
        graph.nodes.map((n) => ({ id: n.id, width: W, height: H })),
        graph.edges.map((e) => ({ source: e.to, target: e.from })),
        { rankdir: "TB", nodesep: 36, ranksep: 70 },
      ),
    [graph],
  );

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const simulate = useCallback(
    (ids: string[]) => {
      stop();
      if (ids.length === 0) return;
      const r = analyzeImpact(
        graph.edges.map((e) => ({ from: e.from, to: e.to })),
        ids,
        { maxDepth: depth === "all" ? undefined : Number(depth) },
      );
      setResult(r);
      if (reduceMotion || r.maxLevel === 0) {
        setLitLevel(r.maxLevel);
        return;
      }
      setLitLevel(0);
      let l = 0;
      timer.current = setInterval(() => {
        l++;
        setLitLevel(l);
        if (l >= r.maxLevel) stop();
      }, MOTION.rippleLevelMs);
    },
    [graph.edges, depth, reduceMotion],
  );

  // Arriving from an item page with ?simulate=… runs the simulation right away.
  const autoRan = useRef(false);
  useEffect(() => {
    if (!autoRan.current && initialSelection.length) {
      autoRan.current = true;
      simulate(initialSelection);
    }
  }, [initialSelection, simulate]);

  const reset = () => {
    stop();
    setResult(null);
    setLitLevel(0);
  };
  const toggle = (id: string) => {
    if (result) reset();
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const levelOf = useMemo(() => new Map(result?.impacted.map((i) => [i.id, i]) ?? []), [result]);
  const pathEdges = useMemo(() => {
    const set = new Set<string>();
    for (const i of result?.impacted ?? []) {
      const p = i.path;
      set.add(`${p[p.length - 2]}>${p[p.length - 1]}`);
    }
    return set;
  }, [result]);

  const nodes: SciNode[] = graph.nodes.map((n) => {
    let state: NodeState = selected.includes(n.id) ? "selected" : "idle";
    const imp = levelOf.get(n.id);
    if (result) state = result.sources.includes(n.id) ? "source" : imp && imp.level <= litLevel ? "lit" : "dim";
    return {
      id: n.id,
      type: "sci",
      position: positions.get(n.id)!,
      data: { key: n.key, name: n.name, type: n.type, status: n.status, version: n.version, state, level: imp?.level },
      draggable: false,
    };
  });

  const edges: Edge[] = graph.edges.map((e) => {
    const target = levelOf.get(e.from);
    const active = !!result && pathEdges.has(`${e.to}>${e.from}`) && !!target && target.level <= litLevel;
    return {
      id: e.id,
      source: e.to,
      target: e.from,
      label: DEP_TYPE_LABEL[e.type],
      labelStyle: { fontSize: 10 },
      className: active ? "cf-edge-flow" : undefined,
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: active ? "#F59E0B" : undefined },
      style: active ? { stroke: "#F59E0B", strokeWidth: 2 } : result ? { opacity: 0.25 } : undefined,
      zIndex: active ? 10 : 0,
    };
  });

  const levels = result ? Object.keys(result.countsByLevel).map(Number).sort((a, b) => a - b) : [];

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3 text-small text-muted-foreground">
          {SCI_TYPES.filter((t) => graph.nodes.some((n) => n.type === t)).map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: SCI_TYPE_META[t].color }} /> {SCI_TYPE_META[t].label}
            </span>
          ))}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setAsList((l) => !l)} aria-pressed={asList}>
            {asList ? <Network /> : <List />} {asList ? "Show graph" : "Show as list"}
          </Button>
        </div>
        {asList ? (
          <div className="cf-card divide-y divide-border">
            {graph.nodes.map((n) => {
              const deps = graph.edges.filter((e) => e.from === n.id).map((e) => byId.get(e.to)!.key);
              const imp = levelOf.get(n.id);
              return (
                <label key={n.id} className="flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-surface-2/60">
                  <Checkbox checked={selected.includes(n.id)} onCheckedChange={() => toggle(n.id)} aria-label={`Select ${n.key}`} />
                  <SciTypeIcon type={n.type} />
                  <span className="w-28 font-mono">{n.key}</span>
                  <span className="min-w-0 flex-1 truncate">{n.name}</span>
                  <span className="hidden text-small text-muted-foreground md:block">{deps.length ? `depends on ${deps.join(", ")}` : "no dependencies"}</span>
                  {result && (imp ? <span className="font-mono text-small text-warning-ink">L{imp.level}</span> : result.sources.includes(n.id) && <span className="text-small text-primary-ink">changed</span>)}
                </label>
              );
            })}
          </div>
        ) : (
          <div className="cf-card cf-dot-grid h-[680px] overflow-hidden" aria-label="Dependency graph. Use the list view for a keyboard-friendly alternative.">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              forceColorMode={colorMode}
              fitView
              fitViewOptions={{ padding: 0.15 }}
              nodesConnectable={false}
              elementsSelectable={false}
              onNodeClick={(_, n) => toggle(n.id)}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--cf-dot)" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        )}
      </div>

      <aside className="cf-card h-fit space-y-4 p-4" aria-label="Impact simulator">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-h3">
            <Zap className="size-4 text-warning-ink" aria-hidden="true" /> Simulate a change
          </h2>
          <p className="text-small text-muted-foreground">Click items on the graph (or tick them in the list), then run the simulation.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {selected.length === 0 && <span className="text-small text-muted-foreground">Nothing selected.</span>}
          {selected.map((id) => (
            <span key={id} className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-small">
              {byId.get(id)?.key}
              <button type="button" onClick={() => toggle(id)} aria-label={`Remove ${byId.get(id)?.key}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Select value={depth} onValueChange={(v) => (reset(), setDepth(v))}>
            <SelectTrigger className="w-36" aria-label="Depth limit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All levels</SelectItem>
              {[1, 2, 3].map((d) => (
                <SelectItem key={d} value={String(d)}>
                  Up to level {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button className="flex-1" onClick={() => simulate(selected)} disabled={selected.length === 0}>
            <Play /> Simulate change
          </Button>
          {result && (
            <Button variant="ghost" size="icon" onClick={reset} aria-label="Reset simulation">
              <RotateCcw />
            </Button>
          )}
        </div>

        <div aria-live="polite">
          {result && (
            <div className="space-y-3">
              <p>
                <span className="font-heading text-kpi font-bold tabular">{result.total}</span>{" "}
                <span className="text-muted-foreground">item{result.total === 1 ? "" : "s"} impacted</span>
              </p>
              {result.total === 0 && <p className="text-small text-muted-foreground">Nothing depends on the selected item(s).</p>}
              {levels.map((l) => (
                <motion.div
                  key={l}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: l <= litLevel ? 1 : 0.3, x: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-1"
                >
                  <h3 className="text-small font-medium text-muted-foreground">
                    Level {l} · {l === 1 ? "direct" : "indirect"} ({result.countsByLevel[l]})
                  </h3>
                  <ul className="space-y-1.5">
                    {result.impacted
                      .filter((i) => i.level === l)
                      .map((i) => (
                        <li key={i.id}>
                          <Link href={`/p/${projectId}/items/${i.id}`} className="font-mono text-small hover:text-primary-ink">
                            {byId.get(i.id)?.key}
                          </Link>{" "}
                          <span className="text-small text-muted-foreground">{byId.get(i.id)?.name}</span>
                          <span className="block font-mono text-[11px] text-muted-foreground">{i.path.map((p) => byId.get(p)?.key).join(" → ")}</span>
                        </li>
                      ))}
                  </ul>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
