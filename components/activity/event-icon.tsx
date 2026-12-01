import {
  Boxes,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  FilePlus2,
  FileCheck2,
  Gavel,
  GitCommitVertical,
  Link2,
  Lock,
  LockOpen,
  MessageSquare,
  Milestone,
  Send,
  ShieldCheck,
  UserPlus,
  XCircle,
  type LucideIcon,
} from "lucide-react";

const BY_TYPE: Record<string, LucideIcon> = {
  "cr.submitted": Send,
  "cr.evaluated": FileCheck2,
  "cr.approved": Gavel,
  "cr.rejected": XCircle,
  "cr.deferred": Gavel,
  "cr.eco_issued": ClipboardCheck,
  "cr.closed": ShieldCheck,
  "cr.audit_failed": XCircle,
  "cr.commented": MessageSquare,
  "review.approved": CheckCircle2,
  "review.changes_requested": XCircle,
  "sci.registered": FilePlus2,
  "sci.version_saved": GitCommitVertical,
  "sci.checked_in": GitCommitVertical,
  "sci.checked_out": Lock,
  "sci.lock_released": LockOpen,
  "dependency.added": Link2,
  "baseline.created": Milestone,
  "baseline.audited": ShieldCheck,
  "member.added": UserPlus,
};

export function eventIcon(type: string): LucideIcon {
  return BY_TYPE[type] ?? (type.startsWith("sci.") ? Boxes : CircleDot);
}
