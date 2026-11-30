import { describe, expect, it } from "vitest";
import { analyzeImpact, detectCycle, findAnyCycle, groupByLevel } from "../impact";
import { CC_DEPENDENCIES } from "../fixtures/campusconnect";

const edges = CC_DEPENDENCIES;
const levelSet = (r: ReturnType<typeof analyzeImpact>, level: number) =>
  new Set(r.impacted.filter((i) => i.level === level).map((i) => i.id));

describe("impact analysis on the CampusConnect graph (spec §11)", () => {
  it("change Event → L1 {Registration, Notification, Test plan}, L2 {Payment}, total 4", () => {
    const r = analyzeImpact(edges, ["Event"]);
    expect(levelSet(r, 1)).toEqual(new Set(["Registration", "Notification", "Test plan"]));
    expect(levelSet(r, 2)).toEqual(new Set(["Payment"]));
    expect(r.total).toBe(4);
    expect(r.countsByLevel).toEqual({ 1: 3, 2: 1 });
  });

  it("change SRS → 3 + 3 + 2 + 1 = 9", () => {
    const r = analyzeImpact(edges, ["SRS"]);
    expect(levelSet(r, 1)).toEqual(new Set(["Architecture", "Test plan", "User manual"]));
    expect(levelSet(r, 2)).toEqual(new Set(["DB schema", "Auth", "Event"]));
    expect(levelSet(r, 3)).toEqual(new Set(["Registration", "Notification"]));
    expect(levelSet(r, 4)).toEqual(new Set(["Payment"]));
    expect(r.total).toBe(9);
    expect(r.maxLevel).toBe(4);
  });

  it("change Payment → L1 {Test plan}, total 1", () => {
    const r = analyzeImpact(edges, ["Payment"]);
    expect(levelSet(r, 1)).toEqual(new Set(["Test plan"]));
    expect(r.total).toBe(1);
  });

  it("multi-source {Auth, Event}: each SCI once at its minimum level", () => {
    const r = analyzeImpact(edges, ["Auth", "Event"]);
    const ids = r.impacted.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(r.impacted.find((i) => i.id === "Registration")?.level).toBe(1);
    expect(r.impacted.find((i) => i.id === "Payment")?.level).toBe(2);
    expect(ids).not.toContain("Auth");
    expect(ids).not.toContain("Event");
  });

  it("depth limit 1 on SRS → only the 3 level-1 SCIs", () => {
    const r = analyzeImpact(edges, ["SRS"], { maxDepth: 1 });
    expect(r.impacted.map((i) => i.id).sort()).toEqual(["Architecture", "Test plan", "User manual"]);
    expect(r.total).toBe(3);
  });
});

describe("impact details", () => {
  it("records the path that reaches each item", () => {
    const r = analyzeImpact(edges, ["Event"]);
    expect(r.impacted.find((i) => i.id === "Payment")?.path).toEqual(["Event", "Registration", "Payment"]);
    expect(r.impacted.find((i) => i.id === "Registration")?.path).toEqual(["Event", "Registration"]);
  });
  it("no dependents / unknown / empty sources", () => {
    expect(analyzeImpact(edges, ["User manual"]).total).toBe(0);
    expect(analyzeImpact(edges, ["Nope"]).total).toBe(0);
    expect(analyzeImpact(edges, []).total).toBe(0);
  });
  it("deduplicates sources and tolerates duplicate edges", () => {
    const r = analyzeImpact([...edges, { from: "Payment", to: "Registration" }], ["Event", "Event"]);
    expect(r.sources).toEqual(["Event"]);
    expect(r.total).toBe(4);
  });
  it("groups by level in order", () => {
    const g = groupByLevel(analyzeImpact(edges, ["SRS"]));
    expect(g.map((l) => l.length)).toEqual([3, 3, 2, 1]);
  });
});

describe("dependency cycle prevention (spec §11)", () => {
  it("add User manual → Event: allowed", () => {
    expect(detectCycle(edges, { from: "User manual", to: "Event" })).toBeNull();
  });
  it("add SRS → Test plan: rejected with [SRS, Test plan, SRS]", () => {
    expect(detectCycle(edges, { from: "SRS", to: "Test plan" })).toEqual(["SRS", "Test plan", "SRS"]);
  });
  it("add Architecture → Payment: rejected with [Architecture, Payment, Registration, Event, Architecture]", () => {
    expect(detectCycle(edges, { from: "Architecture", to: "Payment" })).toEqual([
      "Architecture",
      "Payment",
      "Registration",
      "Event",
      "Architecture",
    ]);
  });
  it("self-dependency is a cycle", () => {
    expect(detectCycle(edges, { from: "Auth", to: "Auth" })).toEqual(["Auth", "Auth"]);
  });
  it("seed graph is acyclic; a cyclic graph is detected", () => {
    expect(findAnyCycle(edges)).toBeNull();
    expect(findAnyCycle([...edges, { from: "SRS", to: "User manual" }])).toEqual(["SRS", "User manual", "SRS"]);
  });
});
