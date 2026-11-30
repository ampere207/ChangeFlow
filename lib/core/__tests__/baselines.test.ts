import { describe, expect, it } from "vitest";
import { compareBaselineItems } from "../baselines";

describe("compareBaselineItems", () => {
  it("lists added, removed, changed (with version jump) and unchanged SCIs", () => {
    const r = compareBaselineItems(
      [
        { sciId: "srs", version: "1.2" },
        { sciId: "arch", version: "1.2" },
        { sciId: "old", version: "1.0" },
      ],
      [
        { sciId: "srs", version: "1.2" },
        { sciId: "arch", version: "2.0" },
        { sciId: "event", version: "1.3" },
      ],
    );
    expect(r.added).toEqual([{ sciId: "event", version: "1.3" }]);
    expect(r.removed).toEqual([{ sciId: "old", version: "1.0" }]);
    expect(r.changed).toEqual([{ sciId: "arch", from: "1.2", to: "2.0", direction: "up" }]);
    expect(r.unchanged).toEqual([{ sciId: "srs", version: "1.2" }]);
  });
  it("detects a version that went backwards (compared in the other order)", () => {
    expect(compareBaselineItems([{ sciId: "x", version: "1.10" }], [{ sciId: "x", version: "1.9" }]).changed[0]?.direction).toBe("down");
  });
});
