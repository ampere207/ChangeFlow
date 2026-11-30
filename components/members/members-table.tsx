"use client";

import { useState, useTransition } from "react";
import { motion } from "motion/react";
import { Loader2, Pencil, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserAvatar } from "@/components/common/user-avatar";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ROLE_META } from "@/components/common/role-meta";
import { runAction } from "@/components/common/run-action";
import { removeMember, updateMemberRoles } from "@/lib/actions/members";
import type { Role } from "@/lib/core/types";
import { MOTION } from "@/lib/design/tokens";
import { RolePicker } from "./role-picker";

export interface MemberRow {
  id: string;
  roles: Role[];
  user: { id: string; name: string; email: string; avatarColor: string };
}

function EditRoles({ projectId, member }: { projectId: string; member: MemberRow }) {
  const [open, setOpen] = useState(false);
  const [roles, setRoles] = useState<Role[]>(member.roles);
  const [pending, start] = useTransition();
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setRoles(member.roles);
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Edit roles for ${member.user.name}`}>
          <Pencil />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <RolePicker value={roles} onChange={setRoles} idPrefix={`edit-${member.id}`} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={pending || roles.length === 0}
            onClick={() =>
              start(async () => {
                const ok = await runAction(updateMemberRoles({ projectId, memberId: member.id, roles }), "Roles updated");
                if (ok) setOpen(false);
              })
            }
          >
            {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
            Save roles
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function MembersTable({
  projectId,
  members,
  canManage,
  currentUserId,
}: {
  projectId: string;
  members: MemberRow[];
  canManage: boolean;
  currentUserId: string;
}) {
  return (
    <div className="cf-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Member</TableHead>
            <TableHead>Roles</TableHead>
            {canManage && <TableHead className="w-24 pr-4 text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((m, i) => (
            <motion.tr
              key={m.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * MOTION.stagger, duration: 0.2 }}
              className="border-b border-border last:border-0"
            >
              <TableCell className="pl-4">
                <div className="flex items-center gap-3">
                  <UserAvatar name={m.user.name} color={m.user.avatarColor} size={32} />
                  <div className="min-w-0">
                    <div className="font-medium">
                      {m.user.name} {m.user.id === currentUserId && <span className="text-muted-foreground">(you)</span>}
                    </div>
                    <div className="truncate text-small text-muted-foreground">{m.user.email}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {m.roles.map((r) => (
                    <span key={r} className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] text-muted-foreground">
                      {ROLE_META[r].label}
                    </span>
                  ))}
                </div>
              </TableCell>
              {canManage && (
                <TableCell className="pr-4 text-right">
                  <div className="flex justify-end gap-1">
                    <EditRoles projectId={projectId} member={m} />
                    <ConfirmDialog
                      title={`Remove ${m.user.name}?`}
                      consequence={`${m.user.name} loses access to this project. Their past changes, versions and activity stay in the record.`}
                      confirmLabel="Remove member"
                      destructive
                      onConfirm={async () => !!(await runAction(removeMember({ projectId, memberId: m.id }), "Member removed"))}
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${m.user.name}`}>
                          <UserMinus />
                        </Button>
                      }
                    />
                  </div>
                </TableCell>
              )}
            </motion.tr>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
