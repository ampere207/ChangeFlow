"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { Columns2, Rows3, UnfoldVertical } from "lucide-react";
import type { DiffLineView, DiffView } from "@/lib/diff/build";
import { collapseUnchanged } from "@/lib/diff/compute";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const MODE_KEY = "cf.diff.mode";

function Spans({ line }: { line: DiffLineView }) {
  return (
    <>
      {line.spans.map((s, i) => (
        <span
          key={i}
          style={s.style as React.CSSProperties | undefined}
          className={cn(s.kind === "add" && "cf-word-add", s.kind === "del" && "cf-word-del")}
        >
          {s.text}
        </span>
      ))}
      {line.spans.length === 0 && " "}
    </>
  );
}

const rowBg = (kind?: DiffLineView["kind"]) => (kind === "add" ? "cf-diff-add" : kind === "del" ? "cf-diff-del" : "");
const sign = (kind?: DiffLineView["kind"]) => (kind === "add" ? "+" : kind === "del" ? "−" : " ");

function Gap({ count, onExpand, colSpan }: { count: number; onExpand: () => void; colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="bg-surface-2/60 px-3 py-1">
        <button type="button" onClick={onExpand} className="inline-flex items-center gap-1.5 text-small text-muted-foreground hover:text-foreground">
          <UnfoldVertical className="size-3.5" aria-hidden="true" /> {count} unchanged line{count === 1 ? "" : "s"}
        </button>
      </td>
    </tr>
  );
}

/** Side-by-side and inline diff with word highlights and syntax colours (spec §5.2). */
export function DiffViewer({ diff, fromLabel, toLabel }: { diff: DiffView; fromLabel: string; toLabel: string }) {
  const [mode, setMode] = useState<"split" | "inline">("split");
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    try {
      const m = localStorage.getItem(MODE_KEY);
      if (m === "split" || m === "inline") setMode(m);
    } catch {}
  }, []);
  const changeMode = (m: "split" | "inline") => {
    setMode(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {}
  };

  const rows = useMemo(() => {
    const out: { left?: DiffLineView; right?: DiffLineView }[] = [];
    const ls = diff.lines;
    for (let i = 0; i < ls.length; ) {
      if (ls[i]!.kind === "same") {
        out.push({ left: ls[i], right: ls[i] });
        i++;
        continue;
      }
      const dels: DiffLineView[] = [];
      const adds: DiffLineView[] = [];
      while (i < ls.length && ls[i]!.kind === "del") dels.push(ls[i++]!);
      while (i < ls.length && ls[i]!.kind === "add") adds.push(ls[i++]!);
      for (let k = 0; k < Math.max(dels.length, adds.length); k++) out.push({ left: dels[k], right: adds[k] });
    }
    return out;
  }, [diff.lines]);

  const unchanged = diff.added + diff.removed === 0;
  const inlineItems = expanded ? diff.lines.map((item) => ({ type: "item" as const, item })) : collapseUnchanged(diff.lines, (l) => l.kind !== "same");
  const splitItems = expanded
    ? rows.map((item) => ({ type: "item" as const, item }))
    : collapseUnchanged(rows, (r) => r.left?.kind !== "same" || r.right?.kind !== "same");

  return (
    <div className="cf-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2.5">
        <span className="font-mono text-small">
          {fromLabel} → {toLabel}
        </span>
        <span className="font-mono text-small tabular">
          <span className="text-primary-ink">+{diff.added}</span> <span className="text-danger-ink">−{diff.removed}</span>
        </span>
        <div className="ml-auto flex rounded-lg border border-border p-0.5" role="group" aria-label="Diff layout">
          <Button variant={mode === "split" ? "secondary" : "ghost"} size="sm" onClick={() => changeMode("split")} aria-pressed={mode === "split"}>
            <Columns2 /> Side by side
          </Button>
          <Button variant={mode === "inline" ? "secondary" : "ghost"} size="sm" onClick={() => changeMode("inline")} aria-pressed={mode === "inline"}>
            <Rows3 /> Inline
          </Button>
        </div>
      </div>
      {unchanged ? (
        <p className="p-6 text-center text-muted-foreground">These versions have identical content.</p>
      ) : (
        <div className="cf-code max-h-[70vh] overflow-auto">
          <table className="w-full border-collapse font-mono text-[12.5px] leading-[1.6]">
            {mode === "inline" ? (
              <tbody>
                {inlineItems.map((it, i) =>
                  it.type === "gap" ? (
                    <Gap key={`g${i}`} count={it.count} onExpand={() => setExpanded(true)} colSpan={4} />
                  ) : (
                    <tr key={i} className={rowBg(it.item.kind)}>
                      <td className="w-10 px-2 text-right text-muted-foreground/70 select-none">{it.item.oldNo ?? ""}</td>
                      <td className="w-10 px-2 text-right text-muted-foreground/70 select-none">{it.item.newNo ?? ""}</td>
                      <td className="w-4 text-center text-muted-foreground select-none" aria-hidden="true">
                        {sign(it.item.kind)}
                      </td>
                      <td className="pr-4 whitespace-pre-wrap [overflow-wrap:anywhere]">
                        <span className="sr-only">{it.item.kind === "add" ? "added: " : it.item.kind === "del" ? "removed: " : ""}</span>
                        <Spans line={it.item} />
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            ) : (
              <tbody>
                {splitItems.map((it, i) =>
                  it.type === "gap" ? (
                    <Gap key={`g${i}`} count={it.count} onExpand={() => setExpanded(true)} colSpan={4} />
                  ) : (
                    <tr key={i}>
                      {(["left", "right"] as const).map((side) => {
                        const l = it.item[side];
                        const no = side === "left" ? l?.oldNo : l?.newNo;
                        return (
                          <Fragment key={side}>
                            <td className={cn("w-10 px-2 text-right align-top text-muted-foreground/70 select-none", l ? rowBg(l.kind) : "bg-surface-2/40")}>{no ?? ""}</td>
                            <td
                              className={cn(
                                "w-1/2 pr-4 align-top whitespace-pre-wrap [overflow-wrap:anywhere]",
                                l ? rowBg(l.kind) : "bg-surface-2/40",
                                side === "left" && "border-r border-border",
                              )}
                            >
                              {l && (
                                <>
                                  <span className="sr-only">{l.kind === "add" ? "added: " : l.kind === "del" ? "removed: " : ""}</span>
                                  <Spans line={l} />
                                </>
                              )}
                            </td>
                          </Fragment>
                        );
                      })}
                    </tr>
                  ),
                )}
              </tbody>
            )}
          </table>
          {diff.truncated && <p className="p-3 text-center text-small text-muted-foreground">Diff truncated — showing the first 5,000 lines.</p>}
        </div>
      )}
    </div>
  );
}
