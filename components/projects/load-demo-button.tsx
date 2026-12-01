"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DatabaseZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { loadDemoData } from "@/lib/actions/demo";

export function LoadDemoButton({ exists }: { exists: boolean }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      title={exists ? "Reload the demo project?" : "Load demo data?"}
      consequence={
        exists
          ? "CampusConnect is deleted and recreated with fresh demo data — any changes made in it are lost. Demo accounts get the password demo1234 again. Other projects are not touched."
          : "Creates the CampusConnect demo project with 7 demo accounts (password demo1234), 10 configuration items, 2 baselines and 14 change requests. You become an admin of it."
      }
      confirmLabel={exists ? "Reload demo" : "Load demo data"}
      destructive={exists}
      onConfirm={async () => {
        const res = await loadDemoData();
        if (!res.ok) {
          toast.error(res.error);
          return false;
        }
        toast.success("Demo project ready");
        router.push(`/p/${res.data.projectId}`);
      }}
      trigger={
        <Button variant="outline">
          <DatabaseZap aria-hidden="true" /> {exists ? "Reload demo" : "Load demo data"}
        </Button>
      }
    />
  );
}
