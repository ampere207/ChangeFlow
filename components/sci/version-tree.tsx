"use client";

import "@xyflow/react/dist/style.css";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { GitBranch, List, Milestone, Network } from "lucide-react";
import { Button } from "@/components/ui/button";
import { layoutGraph } from "@/lib/graph/layout";
import { compareVersions } from "@/lib/core/versioning";
import { useFlowColorMode } from "@/components/graph/use-flow-color-mode";
import { cn } from "@/lib/utils";

export type TreeVersion = {
  id: string;
  version: string;
  branch: string | null;
  parentId: string | null;
  summary: string;
  author: string;
  authorColor: string;
  createdAt: string;
  baselines: string[];
};

type VNodeData = TreeVersion & { current: boolean; depth: number };
type VNode = Node<VNodeData, "version">;
const W = 210;
const H = 80;

function VersionNode({ data }: NodeProps<VNode>) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.85, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ delay: data.depth * 0.09, type: "spring", stiffness: 380, damping: 26 }}
      className={cn(
        "relative rounded-[10px] border bg-card px-3 py-2 text-left shadow-sm",
        data.current ? "border-primary ring-2 ring-primary/40" : "border-border",
        data.branch && "border-dashed border-info/60",
      )}
      style={{ width: W, height: H }}
      title={`${data.summary}${data.baselines.length ? `\nIn: ${data.baselines.join(", ")}` : ""}`}
    >
      <Handle type="target" position={Position.Top} className="!opacity-0" />
      <div className="flex items-center gap-1.5">
        <span className={cn("font-mono text-[13px] font-semibold", data.current && "text-primary-ink")}>v{data.version}</span>
        {data.branch && (
          <span className="inline-flex items-center gap-0.5 truncate rounded-full bg-info/15 px-1.5 text-[10px] text-info-ink">
            <GitBranch className="size-2.5" aria-hidden="true" />
            {data.branch}
          </span>
        )}
        <span className="ml-auto size-2.5 shrink-0 rounded-full" style={{ background: data.authorColor }} title={data.author} />
      </div>
      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{data.summary}</p>
      <p className="truncate text-[10px] text-muted-foreground">
        {data.author} · {new Date(data.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
      </p>
      {data.baselines.length > 0 && (
        <motion.span
          initial={{ y: -14, opacity: 0, rotate: -12 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          transition={{ delay: data.depth * 0.09 + 0.35, type: "spring", stiffness: 500, damping: 18 }}
          className="absolute -top-2.5 -right-2.5 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow"
          aria-label={`Baselined in ${data.baselines.join(", ")}`}
        >
          <Milestone className="size-3.5" />
        </motion.span>
      )}
      <Handle type="source" position={Position.Bottom} className="!opacity-0" />
    </motion.div>
  );
}

const nodeTypes = { version: VersionNode };

/** Version tree (spec §5.2): parent → child, variants dashed, baselined versions flagged. */
export function VersionTree({ versions, base, currentVersionId }: { versions: TreeVersion[]; base: string; currentVersionId: string | null }) {
  const router = useRouter();
  const colorMode = useFlowColorMode();
  const [asList, setAsList] = useState(false);

  const { nodes, edges } = useMemo(() => {
    const byId = new Map(versions.map((v) => [v.id, v]));
    const depth = (v: TreeVersion): number => (v.parentId && byId.has(v.parentId) ? depth(byId.get(v.parentId)!) + 1 : 0);
    const es: Edge[] = versions
      .filter((v) => v.parentId && byId.has(v.parentId))
      .map((v) => ({
        id: `${v.parentId}-${v.id}`,
        source: v.parentId!,
        target: v.id,
        type: "smoothstep",
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        style: v.branch ? { strokeDasharray: "5 4", stroke: "var(--cf-info)" } : undefined,
      }));
    const pos = layoutGraph(
      versions.map((v) => ({ id: v.id, width: W, height: H })),
      es.map((e) => ({ source: e.source, target: e.target })),
      { rankdir: "TB", nodesep: 50, ranksep: 46 },
    );
    const ns: VNode[] = versions.map((v) => ({
      id: v.id,
      type: "version",
      position: pos.get(v.id)!,
      data: { ...v, current: v.id === currentVersionId, depth: depth(v) },
      draggable: false,
    }));
    return { nodes: ns, edges: es };
  }, [versions, currentVersionId]);

  const sorted = [...versions].sort((a, b) => compareVersions(a.version, b.version) || (a.branch ? 1 : -1));

  return (
    <section className="space-y-2" aria-label="Version tree">
      <div className="flex items-center justify-between">
        <p className="text-small text-muted-foreground">Click a version to open it. Dashed nodes are variants; the flag marks baselined versions.</p>
        <Button variant="ghost" size="sm" onClick={() => setAsList((l) => !l)} aria-pressed={asList}>
          {asList ? <Network /> : <List />} {asList ? "Show tree" : "Show as list"}
        </Button>
      </div>
      {asList ? (
        <ul className="cf-card divide-y divide-border">
          {sorted.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-2">
              <span className="font-mono font-semibold">v{v.version}</span>
              {v.branch && <span className="text-small text-info-ink">{v.branch}</span>}
              <span className="text-small text-muted-foreground">
                from {v.parentId ? `v${versions.find((p) => p.id === v.parentId)?.version}` : "—"}
              </span>
              <span className="flex-1 truncate">{v.summary}</span>
              {v.baselines.length > 0 && <span className="text-small text-primary-ink">{v.baselines.join(", ")}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="cf-card cf-dot-grid h-[560px] overflow-hidden">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            forceColorMode={colorMode}
            fitView
            fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
            nodesConnectable={false}
            elementsSelectable={false}
            onNodeClick={(_, n) => router.push(`${base}?v=${n.id}`)}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--cf-dot)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      )}
    </section>
  );
}
