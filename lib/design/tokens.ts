/** JS mirror of the colour tokens in app/globals.css, for charts and graphs (spec §9). */
import type { CrStatus, SciType } from "@/lib/core/types";

export const CR_STATUS_META: Record<CrStatus, { label: string; color: string }> = {
  SUBMITTED: { label: "Submitted", color: "#64748B" },
  UNDER_EVALUATION: { label: "Under evaluation", color: "#38BDF8" },
  PENDING_DECISION: { label: "Pending decision", color: "#F59E0B" },
  APPROVED: { label: "Approved", color: "#12B886" },
  DEFERRED: { label: "Deferred", color: "#A78BFA" },
  REJECTED: { label: "Rejected", color: "#F43F5E" },
  IN_PROGRESS: { label: "In progress", color: "#6366F1" },
  IN_REVIEW: { label: "In review", color: "#EC4899" },
  AUDIT: { label: "Audit", color: "#14B8A6" },
  CLOSED: { label: "Closed", color: "#22C55E" },
  WITHDRAWN: { label: "Withdrawn", color: "#475569" },
};

export const SCI_TYPE_META: Record<SciType, { label: string; color: string }> = {
  REQUIREMENTS: { label: "Requirements", color: "#38BDF8" },
  DESIGN: { label: "Design", color: "#A78BFA" },
  DATABASE: { label: "Database", color: "#F59E0B" },
  SOURCE: { label: "Source", color: "#12B886" },
  TEST: { label: "Test", color: "#EC4899" },
  MANUAL: { label: "Manual", color: "#94A3B8" },
  OTHER: { label: "Other", color: "#64748B" },
};

export const BRAND = {
  primary: "#12B886",
  primaryHover: "#0FA678",
  ai: "#7C5CFF",
  warning: "#F59E0B",
  danger: "#F43F5E",
  info: "#38BDF8",
} as const;

/** Avatar palette assigned to new users. */
export const AVATAR_COLORS = ["#12B886", "#38BDF8", "#A78BFA", "#F59E0B", "#EC4899", "#6366F1", "#14B8A6", "#F43F5E"] as const;

/** Motion constants (spec §9 "Motion"). */
export const MOTION = {
  pageTransition: { duration: 0.22, rise: 6 },
  stagger: 0.035,
  rippleLevelMs: 250,
  countUpMs: 400,
} as const;
