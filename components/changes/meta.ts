import type { ChangeType, Priority } from "@/lib/core/types";

export const CHANGE_TYPE_META: Record<ChangeType, { label: string; hint: string }> = {
  CORRECTIVE: { label: "Corrective", hint: "Fix a defect" },
  ADAPTIVE: { label: "Adaptive", hint: "Adapt to an environment change (platform, SDK, regulation)" },
  PERFECTIVE: { label: "Perfective", hint: "Enhancement or new capability" },
  PREVENTIVE: { label: "Preventive", hint: "Reduce future risk (refactor, hardening)" },
};

export const PRIORITY_META: Record<Priority, { label: string; color: string }> = {
  LOW: { label: "Low", color: "#64748B" },
  MEDIUM: { label: "Medium", color: "#38BDF8" },
  HIGH: { label: "High", color: "#F59E0B" },
  CRITICAL: { label: "Critical", color: "#F43F5E" },
};

/** Kanban column order (spec §5.4 states). */
export const BOARD_COLUMNS = [
  "SUBMITTED",
  "UNDER_EVALUATION",
  "PENDING_DECISION",
  "APPROVED",
  "DEFERRED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "AUDIT",
  "CLOSED",
  "REJECTED",
  "WITHDRAWN",
] as const;
