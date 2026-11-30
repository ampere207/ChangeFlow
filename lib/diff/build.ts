import "server-only";
import { computeLineDiff, mergeTokensAndSegments, type SegKind, type StyledSpan } from "./compute";
import { tokenizeLines, type CodeLang } from "@/lib/highlight";

export interface DiffLineView {
  kind: SegKind;
  oldNo?: number;
  newNo?: number;
  spans: StyledSpan[];
}
export interface DiffView {
  lines: DiffLineView[];
  added: number;
  removed: number;
  /** More than MAX_LINES lines; the view shows the first part only. */
  truncated: boolean;
}

const MAX_LINES = 5000;

/** Server-side: line/word diff plus syntax highlighting, ready for the client viewer. */
export async function buildDiffView(oldText: string, newText: string, lang: CodeLang | null): Promise<DiffView> {
  const diff = computeLineDiff(oldText, newText);
  const [oldTokens, newTokens] = lang ? await Promise.all([tokenizeLines(oldText, lang), tokenizeLines(newText, lang)]) : [[], []];
  const truncated = diff.lines.length > MAX_LINES;
  const lines = diff.lines.slice(0, MAX_LINES).map((l) => {
    const tokens = l.kind === "add" || (l.kind === "same" && l.newNo) ? newTokens[(l.newNo ?? 0) - 1] : oldTokens[(l.oldNo ?? 0) - 1];
    return { kind: l.kind, oldNo: l.oldNo, newNo: l.newNo, spans: mergeTokensAndSegments(tokens, l.segments, l.text) };
  });
  return { lines, added: diff.added, removed: diff.removed, truncated };
}
