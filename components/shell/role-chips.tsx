"use client";

import { useShell } from "./app-shell";

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Admin",
  REQUESTER: "Requester",
  DEVELOPER: "Developer",
  REVIEWER: "Reviewer",
  CCA: "CCA",
  AUDITOR: "Auditor",
};

/** Roles the user holds in the current project (spec §9 top bar). */
export function RoleChips() {
  const { currentProject } = useShell();
  if (!currentProject) return null;
  return (
    <ul className="hidden items-center gap-1 lg:flex" aria-label="Your roles in this project">
      {currentProject.roles.map((r) => (
        <li key={r} className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          {ROLE_LABEL[r] ?? r}
        </li>
      ))}
    </ul>
  );
}
