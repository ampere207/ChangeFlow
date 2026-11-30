/**
 * Impact analysis and dependency validation (spec §5.5).
 * An edge `{ from, to }` means "from depends on to": changing `to` may impact `from`.
 * All traversals follow edge insertion order, so results (and cycle paths) are deterministic.
 */

export interface DepEdge {
  from: string;
  to: string;
}

export interface ImpactedItem {
  id: string;
  /** 1 = directly depends on a changed item, 2+ = indirect. */
  level: number;
  /** Shortest path from a changed item to this one, e.g. ["Event", "Registration", "Payment"]. */
  path: string[];
}

export interface ImpactResult {
  sources: string[];
  impacted: ImpactedItem[];
  /** level → number of items at that level */
  countsByLevel: Record<number, number>;
  total: number;
  maxLevel: number;
}

function adjacency(edges: readonly DepEdge[], direction: "dependents" | "dependencies") {
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    const [k, v] = direction === "dependents" ? [e.to, e.from] : [e.from, e.to];
    const list = adj.get(k);
    if (list) {
      if (!list.includes(v)) list.push(v);
    } else adj.set(k, [v]);
  }
  return adj;
}

/**
 * Multi-source BFS over reverse dependency edges. Each impacted item is reported once,
 * at its minimum level. Changed items themselves are not reported.
 */
export function analyzeImpact(edges: readonly DepEdge[], changed: readonly string[], opts: { maxDepth?: number } = {}): ImpactResult {
  const maxDepth = opts.maxDepth ?? Infinity;
  const dependents = adjacency(edges, "dependents");
  const sources = [...new Set(changed)];
  const paths = new Map<string, string[]>(sources.map((s) => [s, [s]]));
  const impacted: ImpactedItem[] = [];
  let frontier = sources;
  let level = 0;

  while (frontier.length > 0 && level < maxDepth) {
    level++;
    const next: string[] = [];
    for (const node of frontier) {
      for (const dep of dependents.get(node) ?? []) {
        if (paths.has(dep)) continue;
        const path = [...paths.get(node)!, dep];
        paths.set(dep, path);
        impacted.push({ id: dep, level, path });
        next.push(dep);
      }
    }
    frontier = next;
  }

  const countsByLevel: Record<number, number> = {};
  for (const i of impacted) countsByLevel[i.level] = (countsByLevel[i.level] ?? 0) + 1;
  return {
    sources,
    impacted,
    countsByLevel,
    total: impacted.length,
    maxLevel: impacted.reduce((m, i) => Math.max(m, i.level), 0),
  };
}

/** Items grouped by level, for the "ripple" animation and side panel. */
export function groupByLevel(result: ImpactResult): ImpactedItem[][] {
  const groups: ImpactedItem[][] = [];
  for (const i of result.impacted) (groups[i.level - 1] ??= []).push(i);
  return groups;
}

/**
 * Would adding `newEdge` create a cycle? Returns the cycle path starting and ending at
 * `newEdge.from` (e.g. ["SRS", "Test plan", "SRS"]) or null when the edge is safe.
 * Uses BFS from `newEdge.to` along existing "depends on" edges, so the path is the shortest one.
 */
export function detectCycle(edges: readonly DepEdge[], newEdge: DepEdge): string[] | null {
  const { from, to } = newEdge;
  if (from === to) return [from, from];
  const deps = adjacency(edges, "dependencies");
  const prev = new Map<string, string | null>([[to, null]]);
  const queue = [to];
  while (queue.length) {
    const node = queue.shift()!;
    if (node === from) {
      const path: string[] = [];
      for (let n: string | null = node; n !== null; n = prev.get(n)!) path.unshift(n);
      return [from, ...path];
    }
    for (const d of deps.get(node) ?? []) {
      if (!prev.has(d)) {
        prev.set(d, node);
        queue.push(d);
      }
    }
  }
  return null;
}

/** First cycle found in a whole edge list, or null if it is acyclic (sanity check for seeded/imported data). */
export function findAnyCycle(edges: readonly DepEdge[]): string[] | null {
  const seen: DepEdge[] = [];
  for (const e of edges) {
    const cycle = detectCycle(seen, e);
    if (cycle) return cycle;
    seen.push(e);
  }
  return null;
}
