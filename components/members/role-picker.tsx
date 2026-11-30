"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { ROLES, type Role } from "@/lib/core/types";
import { ROLE_META } from "@/components/common/role-meta";

/** Multi-select list of project roles with descriptions. */
export function RolePicker({ value, onChange, idPrefix }: { value: Role[]; onChange: (roles: Role[]) => void; idPrefix: string }) {
  return (
    <fieldset className="space-y-1">
      <legend className="sr-only">Roles</legend>
      {ROLES.map((r) => {
        const id = `${idPrefix}-${r}`;
        const checked = value.includes(r);
        return (
          <label key={r} htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-md px-2 py-1.5 hover:bg-surface-2">
            <Checkbox
              id={id}
              checked={checked}
              onCheckedChange={(c) => onChange(c ? [...value, r] : value.filter((x) => x !== r))}
              className="mt-0.5"
            />
            <span>
              <span className="block font-medium">{ROLE_META[r].label}</span>
              <span className="block text-small text-muted-foreground">{ROLE_META[r].description}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
