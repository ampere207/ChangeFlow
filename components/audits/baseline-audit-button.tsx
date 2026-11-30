"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { auditBaseline } from "@/lib/actions/changes";

export function BaselineAuditButton({ projectId, baselineId, name }: { projectId: string; baselineId: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await auditBaseline({ projectId, baselineId });
          if (!res.ok) return void toast.error(res.error);
          if (res.data.result === "PASS") toast.success(`“${name}” passed: every item is reviewed with no open change request.`);
          else toast.warning(`“${name}”: ${res.data.issues.length} issue(s) — ${res.data.issues.map((i) => `${i.key} ${i.problem.replaceAll("_", " ").toLowerCase()}`).join(", ")}`);
          router.refresh();
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Run baseline audit
    </Button>
  );
}
