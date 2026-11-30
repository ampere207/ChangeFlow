import { describe, expect, it } from "vitest";
import {
  compareVersions,
  formatVersion,
  isNewer,
  isValidVersion,
  nextVersionNumber,
  nextMajor,
  nextMinor,
  parseVersion,
  sortVersionsDesc,
  versionLabel,
} from "../versioning";
import { DomainError } from "../errors";

describe("versioning (spec §11)", () => {
  it('next minor of "1.9" is "1.10"', () => expect(nextMinor("1.9")).toBe("1.10"));
  it('next major of "1.10" is "2.0"', () => expect(nextMajor("1.10")).toBe("2.0"));
  it('"1.10" is newer than "1.9"', () => {
    expect(compareVersions("1.10", "1.9")).toBe(1);
    expect(isNewer("1.10", "1.9")).toBe(true);
    expect(isNewer("1.9", "1.10")).toBe(false);
  });
});

describe("versioning details", () => {
  it("parses and formats", () => {
    expect(parseVersion("2.13")).toEqual({ major: 2, minor: 13 });
    expect(formatVersion({ major: 3, minor: 0 })).toBe("3.0");
  });
  it("compares equal, major and minor", () => {
    expect(compareVersions("1.4", "1.4")).toBe(0);
    expect(compareVersions("2.0", "1.99")).toBe(1);
    expect(compareVersions("1.2", "1.3")).toBe(-1);
  });
  it.each(["1", "1.2.3", "v1.2", "01.2", "1.02", "", "a.b"])("rejects %j", (v) => {
    expect(isValidVersion(v)).toBe(false);
    expect(() => parseVersion(v)).toThrow(DomainError);
  });
  it("sorts newest first numerically", () => {
    expect(sortVersionsDesc(["1.9", "1.10", "2.0", "1.2"], (v) => v)).toEqual(["2.0", "1.10", "1.9", "1.2"]);
  });
  it("labels", () => {
    expect(versionLabel("1.4")).toBe("v1.4");
    expect(versionLabel("1.4", "mobile-variant")).toBe("v1.4 (mobile-variant)");
  });
});

describe("nextVersionNumber (main line and variants)", () => {
  const existing = [
    { version: "1.0" },
    { version: "1.1", branch: null },
    { version: "1.2", branch: "mobile-variant" },
    { version: "1.10" },
    { version: "1.9" },
  ];
  it("first version is 1.0", () => expect(nextVersionNumber([])).toBe("1.0"));
  it("main line continues from its highest version", () => expect(nextVersionNumber(existing)).toBe("1.11"));
  it("an existing variant continues from its own latest", () => {
    expect(nextVersionNumber(existing, { branch: "mobile-variant" })).toBe("1.3");
  });
  it("a new variant starts after its parent", () => {
    expect(nextVersionNumber(existing, { branch: "kiosk", parentVersion: "1.1" })).toBe("1.2");
    expect(() => nextVersionNumber(existing, { branch: "kiosk" })).toThrow(/parent/);
  });
  it("blank branch means main line", () => expect(nextVersionNumber(existing, { branch: "  " })).toBe("1.11"));
});
