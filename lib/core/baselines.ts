/**
 * Baseline comparison (spec §5.3): which SCIs were added, removed or changed between two baselines.
 */
import { compareVersions } from "./versioning";

export interface BaselineEntry {
  sciId: string;
  version: string;
}

export interface BaselineComparison {
  added: BaselineEntry[];
  removed: BaselineEntry[];
  changed: { sciId: string; from: string; to: string; direction: "up" | "down" }[];
  unchanged: BaselineEntry[];
}

/** Compare an older baseline with a newer one. */
export function compareBaselineItems(older: readonly BaselineEntry[], newer: readonly BaselineEntry[]): BaselineComparison {
  const a = new Map(older.map((e) => [e.sciId, e.version]));
  const b = new Map(newer.map((e) => [e.sciId, e.version]));
  const out: BaselineComparison = { added: [], removed: [], changed: [], unchanged: [] };
  for (const e of newer) {
    const prev = a.get(e.sciId);
    if (prev === undefined) out.added.push(e);
    else if (prev === e.version) out.unchanged.push(e);
    else out.changed.push({ sciId: e.sciId, from: prev, to: e.version, direction: compareVersions(e.version, prev) > 0 ? "up" : "down" });
  }
  for (const e of older) if (!b.has(e.sciId)) out.removed.push(e);
  return out;
}
