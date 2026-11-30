"use client";

import { useState, useTransition } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addMember } from "@/lib/actions/members";
import type { Role } from "@/lib/core/types";
import { runAction } from "@/components/common/run-action";
import { RolePicker } from "./role-picker";

export function AddMemberDialog({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const [roles, setRoles] = useState<Role[]>(["REQUESTER"]);
  const [pending, start] = useTransition();

  function onSubmit(form: FormData) {
    start(async () => {
      const data = await runAction(
        addMember({
          projectId,
          email: String(form.get("email") ?? ""),
          name: String(form.get("name") ?? "") || undefined,
          password: String(form.get("password") ?? "") || undefined,
          roles,
        }),
      );
      if (data) {
        toast.success(data.accountCreated ? "Account created and added to the project" : "Member added");
        setOpen(false);
        setRoles(["REQUESTER"]);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus aria-hidden="true" /> Add member
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form action={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Add member</DialogTitle>
            <DialogDescription>
              Enter the email of an existing account. If none exists, fill in a name and initial password to create one (no email is sent).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="member-email">Email</Label>
            <Input id="member-email" name="email" type="email" required autoFocus />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="member-name">
                Name <span className="text-muted-foreground">(new account)</span>
              </Label>
              <Input id="member-name" name="name" maxLength={80} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="member-password">
                Password <span className="text-muted-foreground">(new account)</span>
              </Label>
              <Input id="member-password" name="password" type="password" minLength={8} autoComplete="new-password" />
            </div>
          </div>
          <div className="space-y-1.5">
            <span className="text-sm font-medium">Roles in this project</span>
            <RolePicker value={roles} onChange={setRoles} idPrefix="add" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || roles.length === 0}>
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              Add member
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
