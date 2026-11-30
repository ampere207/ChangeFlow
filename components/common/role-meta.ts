import type { Role } from "@/lib/core/types";

export const ROLE_META: Record<Role, { label: string; description: string }> = {
  ADMIN: { label: "Admin / PM", description: "Everything; manages members, roles and projects" },
  REQUESTER: { label: "Requester", description: "Submits change requests and comments" },
  DEVELOPER: { label: "Developer", description: "Registers SCIs, evaluates CRs, checks out / in" },
  REVIEWER: { label: "Reviewer", description: "Technical reviews of changed SCIs" },
  CCA: { label: "CCA", description: "Approves / rejects / defers CRs, issues ECOs, creates baselines" },
  AUDITOR: { label: "Auditor (SQA)", description: "Configuration audits; closes CRs" },
};
