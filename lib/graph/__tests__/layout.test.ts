import { describe, expect, it } from "vitest";
import { layoutGraph } from "../layout";

describe("layoutGraph", () => {
  it("places parents above children in TB layout", () => {
    const pos = layoutGraph(
      [
        { id: "a", width: 100, height: 40 },
        { id: "b", width: 100, height: 40 },
        { id: "c", width: 100, height: 40 },
      ],
      [
        { source: "a", target: "b" },
        { source: "a", target: "c" },
      ],
    );
    expect(pos.get("a")!.y).toBeLessThan(pos.get("b")!.y);
    expect(pos.get("b")!.y).toBe(pos.get("c")!.y);
    expect(pos.get("b")!.x).not.toBe(pos.get("c")!.x);
  });
});
