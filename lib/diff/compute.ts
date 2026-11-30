/**
 * Line diff with word-level highlights (spec §5.2) — pure, used server-side to build the diff viewer data.
 */
import { diffLines, diffWordsWithSpace } from "diff";

export type SegKind = "same" | "add" | "del";
export interface Seg {
  text: string;
  kind: SegKind;
}
export interface DiffLine {
  kind: SegKind;
  oldNo?: number;
  newNo?: number;
  text: string;
  /** Word-level segments for changed lines that were paired with a counterpart. */
  segments?: Seg[];
}
export interface LineDiff {
  lines: DiffLine[];
  added: number;
  removed: number;
}

const splitLines = (value: string) => {
  const lines = value.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
};

function wordSegments(a: string, b: string): { del: Seg[]; add: Seg[] } {
  const del: Seg[] = [];
  const add: Seg[] = [];
  for (const part of diffWordsWithSpace(a, b)) {
    if (part.added) add.push({ text: part.value, kind: "add" });
    else if (part.removed) del.push({ text: part.value, kind: "del" });
    else {
      del.push({ text: part.value, kind: "same" });
      add.push({ text: part.value, kind: "same" });
    }
  }
  return { del, add };
}

export function computeLineDiff(oldText: string, newText: string): LineDiff {
  const norm = (s: string) => (s.endsWith("\n") || s === "" ? s : s + "\n");
  const parts = diffLines(norm(oldText), norm(newText));
  const lines: DiffLine[] = [];
  let o = 1;
  let n = 1;
  let added = 0;
  let removed = 0;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    if (part.removed) {
      const delLines = splitLines(part.value);
      const next = parts[i + 1];
      const addLines = next?.added ? splitLines(next.value) : [];
      const dels: DiffLine[] = delLines.map((text) => ({ kind: "del", oldNo: o++, text }));
      const adds: DiffLine[] = addLines.map((text) => ({ kind: "add", newNo: n++, text }));
      const pairs = Math.min(dels.length, adds.length);
      for (let k = 0; k < pairs; k++) {
        const { del, add } = wordSegments(dels[k]!.text, adds[k]!.text);
        dels[k]!.segments = del;
        adds[k]!.segments = add;
      }
      lines.push(...dels, ...adds);
      removed += dels.length;
      added += adds.length;
      if (next?.added) i++;
    } else if (part.added) {
      for (const text of splitLines(part.value)) {
        lines.push({ kind: "add", newNo: n++, text });
        added++;
      }
    } else {
      for (const text of splitLines(part.value)) lines.push({ kind: "same", oldNo: o++, newNo: n++, text });
    }
  }
  return { lines, added, removed };
}

export type SideRow = { left?: DiffLine; right?: DiffLine };

/** Rows for the side-by-side view: unchanged lines on both sides, paired del/add on one row. */
export function toSideBySide(lines: readonly DiffLine[]): SideRow[] {
  const rows: SideRow[] = [];
  for (let i = 0; i < lines.length; ) {
    const l = lines[i]!;
    if (l.kind === "same") {
      rows.push({ left: l, right: l });
      i++;
      continue;
    }
    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < lines.length && lines[i]!.kind === "del") dels.push(lines[i++]!);
    while (i < lines.length && lines[i]!.kind === "add") adds.push(lines[i++]!);
    for (let k = 0; k < Math.max(dels.length, adds.length); k++) rows.push({ left: dels[k], right: adds[k] });
  }
  return rows;
}

export type Collapsed<T> = { type: "item"; item: T } | { type: "gap"; count: number };

/** Collapse long unchanged runs, keeping `context` lines around each change. */
export function collapseUnchanged<T>(items: readonly T[], isChange: (t: T) => boolean, context = 3): Collapsed<T>[] {
  const keep = items.map(() => false);
  items.forEach((t, i) => {
    if (!isChange(t)) return;
    for (let k = Math.max(0, i - context); k <= Math.min(items.length - 1, i + context); k++) keep[k] = true;
  });
  const out: Collapsed<T>[] = [];
  let gap = 0;
  items.forEach((item, i) => {
    if (keep[i]) {
      if (gap) {
        out.push({ type: "gap", count: gap });
        gap = 0;
      }
      out.push({ type: "item", item });
    } else gap++;
  });
  if (gap) out.push({ type: "gap", count: gap });
  return out;
}

export interface StyledSpan {
  text: string;
  kind: SegKind;
  style?: Record<string, string>;
}

/**
 * Merge syntax-highlight tokens with word-diff segments for one line: the result keeps both the
 * token colours and the add/del background, splitting wherever either boundary falls.
 */
export function mergeTokensAndSegments(
  tokens: readonly { content: string; style?: Record<string, string> }[] | undefined,
  segments: readonly Seg[] | undefined,
  text: string,
): StyledSpan[] {
  const segs = segments ?? [{ text, kind: "same" as SegKind }];
  const toks = tokens?.length ? tokens : [{ content: text }];
  const out: StyledSpan[] = [];
  let ti = 0;
  let tOff = 0;
  for (const seg of segs) {
    let remaining = seg.text.length;
    let sOff = 0;
    while (remaining > 0 && ti < toks.length) {
      const tok = toks[ti]!;
      const take = Math.min(remaining, tok.content.length - tOff);
      if (take <= 0) {
        ti++;
        tOff = 0;
        continue;
      }
      const piece = seg.text.slice(sOff, sOff + take);
      const segKind: SegKind = segments ? seg.kind : "same";
      const last = out.at(-1);
      if (last && last.kind === segKind && last.style === tok.style) last.text += piece;
      else out.push({ text: piece, kind: segKind, style: tok.style });
      remaining -= take;
      sOff += take;
      tOff += take;
      if (tOff >= tok.content.length) {
        ti++;
        tOff = 0;
      }
    }
    if (remaining > 0) out.push({ text: seg.text.slice(sOff), kind: segments ? seg.kind : "same" });
  }
  return out;
}
