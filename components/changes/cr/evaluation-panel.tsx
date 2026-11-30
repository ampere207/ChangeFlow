"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { runAction } from "@/components/common/run-action";
import { SciTypeIcon } from "@/components/sci/sci-type-icon";
import { startEvaluation, submitEvaluation } from "@/lib/actions/changes";
import { RISK_LEVELS, type CrStatus, type RiskLevel, type SciType } from "@/lib/core/types";
import { cn } from "@/lib/utils";

interface Evaluation {
  evaluator: { name: string; avatarColor: string };
  createdAt: string;
  affected: { id: string; key: string; name: string }[];
  effortDays: number;
  riskLevel: RiskLevel;
  riskDescription: string;
  impactSummary: string;
  testingNeeded: string[];
  alternatives: string[];
  aiAssisted: boolean;
}

const RISK_COLOR: Record<RiskLevel, string> = { LOW: "#12B886", MEDIUM: "#F59E0B", HIGH: "#F43F5E" };
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

export function EvaluationPanel({
  projectId,
  crId,
  crKey,
  status,
  canEvaluate,
  evaluation,
  candidates,
}: {
  projectId: string;
  crId: string;
  crKey: string;
  status: CrStatus;
  canEvaluate: boolean;
  evaluation: Evaluation | null;
  candidates: { id: string; key: string; name: string; type: SciType; suggested: string | null }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [affected, setAffected] = useState<string[]>(candidates.filter((c) => c.suggested).map((c) => c.id));
  const [effort, setEffort] = useState("");
  const [risk, setRisk] = useState<RiskLevel>("MEDIUM");
  const [riskDescription, setRiskDescription] = useState("");
  const [impactSummary, setImpactSummary] = useState("");
  const [testing, setTesting] = useState("");
  const [alternatives, setAlternatives] = useState("");

  if (evaluation) {
    return (
      <section className="cf-card space-y-4 p-5" aria-label="Change report">
        <div className="flex flex-wrap items-center gap-2 text-small text-muted-foreground">
          <UserAvatar name={evaluation.evaluator.name} color={evaluation.evaluator.avatarColor} size={18} /> Evaluated by {evaluation.evaluator.name} ·{" "}
          <RelativeTime date={evaluation.createdAt} />
          {evaluation.aiAssisted && (
            <span className="inline-flex items-center gap-1 rounded-full bg-ai/15 px-2 py-0.5 text-ai">
              <Sparkles className="size-3" /> AI-assisted
            </span>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Effort" value={`${evaluation.effortDays} person-day${evaluation.effortDays === 1 ? "" : "s"}`} />
          <Stat label="Risk" value={evaluation.riskLevel.toLowerCase()} color={RISK_COLOR[evaluation.riskLevel]} />
          <Stat label="Affected SCIs" value={String(evaluation.affected.length)} />
        </div>
        <Field label="Affected SCIs">
          <span className="font-mono">{evaluation.affected.map((a) => a.key).join(", ")}</span>
        </Field>
        <Field label="Impact summary">{evaluation.impactSummary}</Field>
        <Field label="Risk">{evaluation.riskDescription}</Field>
        <Field label="Testing needed">
          <List items={evaluation.testingNeeded} />
        </Field>
        <Field label="Alternatives considered">
          <List items={evaluation.alternatives} />
        </Field>
      </section>
    );
  }

  if (status === "SUBMITTED") {
    return (
      <section className="cf-card space-y-3 p-5">
        <p className="text-muted-foreground">Nobody is evaluating {crKey} yet.</p>
        {canEvaluate && (
          <Button disabled={pending} onClick={() => start(async () => void ((await runAction(startEvaluation({ projectId, crId }), "Evaluation started")) && router.refresh()))}>
            {pending && <Loader2 className="animate-spin" />} Start evaluation
          </Button>
        )}
      </section>
    );
  }
  if (status !== "UNDER_EVALUATION" || !canEvaluate) {
    return <p className="cf-card p-5 text-muted-foreground">{status === "UNDER_EVALUATION" ? "A developer is preparing the change report." : "This change request was not evaluated."}</p>;
  }

  const effortNum = Number(effort);
  const valid = affected.length > 0 && effortNum > 0 && riskDescription.trim() && impactSummary.trim();
  const submit = () =>
    start(async () => {
      const ok = await runAction(
        submitEvaluation({
          projectId,
          crId,
          affectedSciIds: affected,
          effortDays: effortNum,
          riskLevel: risk,
          riskDescription,
          impactSummary,
          testingNeeded: lines(testing),
          alternatives: lines(alternatives),
        }),
        "Change report sent to the CCA",
      );
      if (ok) router.refresh();
    });

  return (
    <section className="cf-card space-y-5 p-5" aria-label="Change report form">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-h3">Change report</h2>
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button variant="outline" disabled className="border-ai/50 text-ai">
                <Sparkles /> Draft with AI
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>AI drafting arrives in Phase 5</TooltipContent>
        </Tooltip>
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Affected SCIs — confirm the final list</span>
        <ul className="grid gap-1 rounded-lg border border-border p-2 sm:grid-cols-2">
          {candidates.map((c) => (
            <li key={c.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2">
                <Checkbox checked={affected.includes(c.id)} onCheckedChange={(v) => setAffected(v ? [...affected, c.id] : affected.filter((x) => x !== c.id))} />
                <SciTypeIcon type={c.type} boxed={false} />
                <span className="font-mono text-small">{c.key}</span>
                <span className="truncate text-small text-muted-foreground">{c.name}</span>
                {c.suggested && <span className="ml-auto shrink-0 rounded-full bg-warning/15 px-1.5 text-[10px] text-warning">{c.suggested}</span>}
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor="ev-effort">Effort (person-days)</Label>
          <Input id="ev-effort" type="number" min={0.5} step={0.5} value={effort} onChange={(e) => setEffort(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <span className="text-sm font-medium">Risk level</span>
          <div role="radiogroup" aria-label="Risk level" className="flex gap-2">
            {RISK_LEVELS.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={risk === r}
                onClick={() => setRisk(r)}
                className={cn("flex-1 rounded-lg border px-3 py-1.5 capitalize", risk === r ? "border-transparent text-[#0D0F12]" : "border-border text-muted-foreground")}
                style={risk === r ? { background: RISK_COLOR[r] } : undefined}
              >
                {r.toLowerCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ev-risk">Risk description</Label>
        <Textarea id="ev-risk" value={riskDescription} onChange={(e) => setRiskDescription(e.target.value)} rows={2} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ev-impact">Impact summary</Label>
        <Textarea id="ev-impact" value={impactSummary} onChange={(e) => setImpactSummary(e.target.value)} rows={3} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ev-testing">Testing needed (one per line)</Label>
          <Textarea id="ev-testing" value={testing} onChange={(e) => setTesting(e.target.value)} rows={3} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ev-alt">Alternatives considered (one per line)</Label>
          <Textarea id="ev-alt" value={alternatives} onChange={(e) => setAlternatives(e.target.value)} rows={3} />
        </div>
      </div>
      <div className="flex justify-end">
        <Button onClick={submit} disabled={!valid || pending}>
          {pending && <Loader2 className="animate-spin" />} Submit change report
        </Button>
      </div>
    </section>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="text-small text-muted-foreground">{label}</div>
      <div className="font-heading text-h2 font-bold capitalize tabular" style={color ? { color } : undefined}>
        {value}
      </div>
    </div>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-small font-medium text-muted-foreground">{label}</h3>
      <div>{children}</div>
    </div>
  );
}
function List({ items }: { items: string[] }) {
  return items.length ? (
    <ul className="list-disc pl-5">
      {items.map((i) => (
        <li key={i}>{i}</li>
      ))}
    </ul>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}
