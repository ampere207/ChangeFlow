"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, ShieldX, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { runAction } from "@/components/common/run-action";
import { submitAudit } from "@/lib/actions/changes";
import { AUDIT_QUESTIONS, validateAuditSubmission, type AuditAnswers, type AuditAnswerValue, type AutoCheck } from "@/lib/core/audit";
import type { CrStatus } from "@/lib/core/types";
import { cn } from "@/lib/utils";

const STATUS_UI = {
  PASS: { icon: CheckCircle2, cls: "text-primary-ink", label: "Auto-check passed" },
  FAIL: { icon: XCircle, cls: "text-danger-ink", label: "Auto-check failed" },
  NEEDS_JUSTIFICATION: { icon: AlertTriangle, cls: "text-warning-ink", label: "Needs your justification" },
} as const;

function Evidence({ evidence }: { evidence: Record<string, unknown> }) {
  const entries = Object.entries(evidence).filter(([, v]) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null));
  if (!entries.length) return null;
  return (
    <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
      {entries.map(([k, v]) => (
        <div key={k} className="flex gap-1">
          <dt>{k.replace(/([A-Z])/g, " $1").toLowerCase()}:</dt>
          <dd className="font-mono">{Array.isArray(v) ? v.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ") : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AuditPanel({
  projectId,
  crId,
  status,
  canAudit,
  checks,
  prefill,
  audits,
}: {
  projectId: string;
  crId: string;
  status: CrStatus;
  canAudit: boolean;
  checks: AutoCheck[];
  prefill: AuditAnswers;
  audits: { id: string; result: "PASS" | "FAIL"; findings: string | null; createdAt: string; auditor: { name: string; avatarColor: string }; answers: Record<string, { value: string; note?: string }> }[];
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<AuditAnswers>(prefill);
  const [findings, setFindings] = useState("");
  const [pending, start] = useTransition();
  const editable = status === "AUDIT" && canAudit;
  const byQ = new Map(checks.map((c) => [c.question, c]));

  let passError: string | null = null;
  try {
    validateAuditSubmission({ result: "PASS", answers, checks });
  } catch (e) {
    passError = (e as Error).message;
  }
  const submit = (result: "PASS" | "FAIL") =>
    start(async () => {
      const ok = await runAction(submitAudit({ projectId, crId, result, answers: answers as Record<string, { value: AuditAnswerValue; note?: string }>, findings }), result === "PASS" ? "Audit passed — the change is closed" : "Audit failed — sent back for rework");
      if (ok) router.refresh();
    });
  const set = (n: number, patch: Partial<{ value: AuditAnswerValue; note: string }>) =>
    setAnswers((a) => ({ ...a, [n]: { value: a[n as 1]?.value ?? "YES", note: a[n as 1]?.note ?? "", ...patch } }));

  return (
    <div className="space-y-6">
      <section className="cf-card divide-y divide-border" aria-label="Configuration audit checklist">
        <h2 className="px-5 py-3 text-h3">Configuration audit checklist</h2>
        {AUDIT_QUESTIONS.map((q) => {
          const check = byQ.get(q.n as 1);
          const ui = check ? STATUS_UI[check.status] : null;
          const a = answers[q.n];
          return (
            <div key={q.n} className="space-y-2 px-5 py-3">
              <p className="flex gap-2">
                <span className="font-mono text-muted-foreground">{q.n}.</span>
                <span className="flex-1">{q.text}</span>
              </p>
              {check && ui && (
                <div className={cn("ml-6 rounded-md bg-surface-2 px-3 py-1.5 text-small", ui.cls)}>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <ui.icon className="size-3.5" aria-hidden="true" /> {ui.label}
                  </span>{" "}
                  <span className="text-foreground">{check.summary}</span>
                  <Evidence evidence={check.evidence} />
                </div>
              )}
              {editable ? (
                <div className="ml-6 flex flex-wrap items-center gap-2">
                  <div role="radiogroup" aria-label={`Answer to question ${q.n}`} className="flex overflow-hidden rounded-lg border border-border">
                    {(["YES", "NO", "NA"] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={a?.value === v}
                        onClick={() => set(q.n, { value: v })}
                        className={cn(
                          "px-3 py-1 text-small",
                          a?.value === v ? (v === "NO" ? "bg-danger text-white" : v === "YES" ? "bg-primary text-primary-foreground" : "bg-muted-foreground text-background") : "text-muted-foreground hover:bg-surface-2",
                        )}
                      >
                        {v === "NA" ? "N/A" : v === "YES" ? "Yes" : "No"}
                      </button>
                    ))}
                  </div>
                  <Input
                    value={a?.note ?? ""}
                    onChange={(e) => set(q.n, { note: e.target.value })}
                    placeholder={check?.status === "NEEDS_JUSTIFICATION" ? "Justify why the untouched items didn't need changing" : "Note (optional)"}
                    className="min-w-60 flex-1"
                    aria-label={`Note for question ${q.n}`}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </section>

      {editable && (
        <section className="cf-card space-y-3 p-5" aria-label="Audit result">
          <h2 className="text-h3">Result</h2>
          {passError && <p className="text-small text-warning-ink">To pass: {passError}</p>}
          <Textarea value={findings} onChange={(e) => setFindings(e.target.value)} rows={3} placeholder="Findings (required to fail the audit)" aria-label="Findings" />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="destructive" disabled={pending || !findings.trim()} onClick={() => submit("FAIL")}>
              <ShieldX /> Fail audit
            </Button>
            <Button disabled={pending || !!passError} onClick={() => submit("PASS")}>
              {pending ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Pass audit &amp; close
            </Button>
          </div>
        </section>
      )}
      {status === "AUDIT" && !canAudit && <p className="text-muted-foreground">Waiting for an auditor who didn&apos;t work on this change.</p>}

      {audits.length > 0 && (
        <section className="cf-card space-y-3 p-5" aria-label="Past audits">
          <h2 className="text-h3">Audit record</h2>
          {audits.map((a) => (
            <div key={a.id} className="flex gap-2.5">
              {a.result === "PASS" ? <ShieldCheck className="size-5 text-primary-ink" /> : <ShieldX className="size-5 text-danger-ink" />}
              <div className="min-w-0">
                <p className={a.result === "PASS" ? "font-medium text-primary-ink" : "font-medium text-danger-ink"}>{a.result === "PASS" ? "Passed" : "Failed"}</p>
                {a.findings && <p className="whitespace-pre-wrap">{a.findings}</p>}
                <p className="flex items-center gap-1.5 text-small text-muted-foreground">
                  <UserAvatar name={a.auditor.name} color={a.auditor.avatarColor} size={14} /> {a.auditor.name} · <RelativeTime date={a.createdAt} />
                </p>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
