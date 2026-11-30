import { describe, expect, it } from "vitest";
import { collapseUnchanged, computeLineDiff, mergeTokensAndSegments, toSideBySide } from "../compute";

describe("computeLineDiff", () => {
  it("counts added and removed lines and numbers both sides", () => {
    const d = computeLineDiff("a\nb\nc\n", "a\nB x\nc\nd\n");
    expect(d.added).toBe(2);
    expect(d.removed).toBe(1);
    expect(d.lines.map((l) => [l.kind, l.oldNo ?? null, l.newNo ?? null, l.text])).toEqual([
      ["same", 1, 1, "a"],
      ["del", 2, null, "b"],
      ["add", null, 2, "B x"],
      ["same", 3, 3, "c"],
      ["add", null, 4, "d"],
    ]);
  });
  it("adds word-level segments to paired lines only", () => {
    const d = computeLineDiff("const a = 1;\n", "const a = 2;\nextra\n");
    const del = d.lines.find((l) => l.kind === "del")!;
    const add = d.lines.find((l) => l.kind === "add" && l.newNo === 1)!;
    expect(del.segments?.filter((s) => s.kind === "del").map((s) => s.text)).toEqual(["1"]);
    expect(add.segments?.filter((s) => s.kind === "add").map((s) => s.text)).toEqual(["2"]);
    expect(d.lines.find((l) => l.text === "extra")?.segments).toBeUndefined();
  });
  it("handles missing trailing newlines and identical text", () => {
    expect(computeLineDiff("a", "a\n").added).toBe(0);
    const same = computeLineDiff("x\ny", "x\ny");
    expect(same.added + same.removed).toBe(0);
    expect(computeLineDiff("", "new").added).toBe(1);
  });
});

describe("toSideBySide", () => {
  it("pairs removed and added lines on the same row", () => {
    const rows = toSideBySide(computeLineDiff("a\nb\nc\n", "a\nB\nB2\nc\n").lines);
    expect(rows.map((r) => [r.left?.text ?? null, r.right?.text ?? null])).toEqual([
      ["a", "a"],
      ["b", "B"],
      [null, "B2"],
      ["c", "c"],
    ]);
  });
});

describe("collapseUnchanged", () => {
  it("keeps context around changes and collapses the rest", () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const out = collapseUnchanged(items, (i) => i === 10, 2);
    expect(out).toEqual([
      { type: "gap", count: 8 },
      ...[8, 9, 10, 11, 12].map((item) => ({ type: "item", item })),
      { type: "gap", count: 7 },
    ]);
  });
  it("collapses everything when nothing changed", () => {
    expect(collapseUnchanged([1, 2, 3], () => false)).toEqual([{ type: "gap", count: 3 }]);
  });
});

describe("mergeTokensAndSegments", () => {
  const red = { "--shiki-dark": "red" };
  const blue = { "--shiki-dark": "blue" };
  it("splits at both token and segment boundaries", () => {
    const spans = mergeTokensAndSegments(
      [
        { content: "const", style: red },
        { content: " a = 2;", style: blue },
      ],
      [
        { text: "const a = ", kind: "same" },
        { text: "2;", kind: "add" },
      ],
      "const a = 2;",
    );
    expect(spans).toEqual([
      { text: "const", kind: "same", style: red },
      { text: " a = ", kind: "same", style: blue },
      { text: "2;", kind: "add", style: blue },
    ]);
  });
  it("falls back to plain text without tokens or segments", () => {
    expect(mergeTokensAndSegments(undefined, undefined, "hello")).toEqual([{ text: "hello", kind: "same", style: undefined }]);
  });
  it("tolerates tokens shorter than the text", () => {
    const spans = mergeTokensAndSegments([{ content: "ab", style: red }], [{ text: "abcd", kind: "del" }], "abcd");
    expect(spans.map((s) => s.text).join("")).toBe("abcd");
  });
});
