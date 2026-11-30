/**
 * Version numbering (spec §5.2): `major.minor`, starting at 1.0.
 * Check-in bumps the minor (1.9 → 1.10, never 2.0); a release baseline may bump the major (1.4 → 2.0).
 */
import { DomainError } from "./errors";

export interface Version {
  major: number;
  minor: number;
}

export const INITIAL_VERSION = "1.0";
const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseVersion(v: string): Version {
  const m = VERSION_RE.exec(v.trim());
  if (!m) throw new DomainError("VALIDATION", `"${v}" is not a valid version (expected major.minor, e.g. 1.4).`);
  return { major: Number(m[1]), minor: Number(m[2]) };
}

export function isValidVersion(v: string): boolean {
  return VERSION_RE.test(v.trim());
}

export function formatVersion({ major, minor }: Version): string {
  return `${major}.${minor}`;
}

/** Next check-in version: 1.9 → 1.10. */
export function nextMinor(v: string): string {
  const { major, minor } = parseVersion(v);
  return formatVersion({ major, minor: minor + 1 });
}

/** Next release version: 1.10 → 2.0. */
export function nextMajor(v: string): string {
  return formatVersion({ major: parseVersion(v).major + 1, minor: 0 });
}

/** Numeric comparison (not string): compareVersions("1.10", "1.9") > 0. */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const x = parseVersion(a);
  const y = parseVersion(b);
  const d = x.major - y.major || x.minor - y.minor;
  return d === 0 ? 0 : d > 0 ? 1 : -1;
}

export function isNewer(a: string, b: string): boolean {
  return compareVersions(a, b) > 0;
}

/** Newest first. */
export function sortVersionsDesc<T>(items: readonly T[], get: (t: T) => string): T[] {
  return [...items].sort((a, b) => compareVersions(get(b), get(a)));
}

/** Display form used across the UI, e.g. "v1.4" or "v1.4 (mobile-variant)". */
export function versionLabel(v: string, branch?: string | null): string {
  return branch ? `v${v} (${branch})` : `v${v}`;
}

/**
 * Number for the next version of an SCI.
 * Main line (branch null): next minor after the highest main-line version (or 1.0 for the first).
 * A branch/variant continues from its own latest version, or from the parent version when it starts.
 */
export function nextVersionNumber(
  existing: readonly { version: string; branch?: string | null }[],
  target: { branch?: string | null; parentVersion?: string | null } = {},
): string {
  const branch = target.branch?.trim() || null;
  const line = existing.filter((v) => (v.branch?.trim() || null) === branch).map((v) => v.version);
  if (line.length) return nextMinor(line.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b)));
  if (branch) {
    if (!target.parentVersion) throw new DomainError("VALIDATION", "A new variant needs a parent version to branch from.");
    return nextMinor(target.parentVersion);
  }
  return INITIAL_VERSION;
}

/** Variant names: lowercase words joined by hyphens, e.g. "mobile-variant". */
export const BRANCH_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
