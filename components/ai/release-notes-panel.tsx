"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { runAction } from "@/components/common/run-action";
import { saveReleaseNotes } from "@/lib/actions/baselines";
import { RELEASE_HEADINGS, type ReleaseNotes } from "@/lib/ai/schemas";
import { AiBadge } from "./ai-badge";
import { AiButton } from "./ai-button";
import { AiShimmer } from "./ai-shimmer";
import { callAi } from "./call";

export type SavedNotes = ReleaseNotes & { aiAssisted?: boolean; savedBy?: string; savedAt?: string };
type Draft = { title: string; highlights: string; sections: { heading: string; items: string }[] };

const toDraft = (n: ReleaseNotes): Draft => ({ title: n.title, highlights: n.highlights.join("\n"), sections: n.sections.map((s) => ({ heading: s.heading, items: s.items.join("\n") })) });
const lines = (s: string) => s.split("\n").map((l) => l.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);

/** Release notes for a baseline (spec §5.3 / §6.3): AI draft → human edits → saved on the baseline. */
export function ReleaseNotesPanel({ projectId, baselineId, baselineName, canEdit, hasCandidates, saved }: { projectId: string; baselineId: string; baselineName: string; canEdit: boolean; hasCandidates: boolean; saved: SavedNotes | null }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [aiRecordId, setAiRecordId] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [pending, start] = useTransition();

  const generate = async () => {
    setLoading(true);
    const res = await callAi<{ notes: ReleaseNotes }>("release-notes", { projectId, baselineId });
    setLoading(false);
    if (!res.ok) return void toast.error(res.error);
    setDraft(toDraft(res.data.notes));
    setAiRecordId(res.data.recordId);
  };
  const save = () =>
    start(async () => {
      if (!draft) return;
      const notes = {
        title: draft.title,
        highlights: lines(draft.highlights),
        sections: draft.sections.map((s) => ({ heading: s.heading.trim(), items: lines(s.items) })).filter((s) => s.heading && s.items.length),
      };
      if (await runAction(saveReleaseNotes({ projectId, baselineId, notes, aiRecordId }), "Release notes saved")) {
        setDraft(null);
        router.refresh();
      }
    });

  return (
    <div className="space-y-3">
      {saved && !draft && (
        <article className="space-y-2 rounded-lg border border-border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-h3">{saved.title}</h3>
            {saved.aiAssisted && <AiBadge label="AI-drafted, human-edited" />}
            {canEdit && (
              <Button size="xs" variant="ghost" className="ml-auto" onClick={() => setDraft(toDraft(saved))}>
                <Pencil /> Edit
              </Button>
            )}
          </div>
          {saved.highlights.length > 0 && (
            <ul className="list-disc pl-5 font-medium">
              {saved.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          )}
          {saved.sections.map((s) => (
            <div key={s.heading}>
              <h4 className="text-small font-semibold text-muted-foreground">{s.heading}</h4>
              <ul className="list-disc pl-5">
                {s.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </div>
          ))}
          {saved.savedBy && <p className="text-[11px] text-muted-foreground">Saved by {saved.savedBy}</p>}
        </article>
      )}

      {canEdit && !draft && (
        <div className="flex flex-wrap gap-2">
          <AiButton onClick={generate} loading={loading} disabled={!hasCandidates}>
            {saved ? "Redraft with AI" : "Write with AI"}
          </AiButton>
          {!saved && (
            <Button variant="outline" onClick={() => setDraft({ title: `${baselineName} release notes`, highlights: "", sections: RELEASE_HEADINGS.map((h) => ({ heading: h, items: "" })) })}>
              <Pencil /> Write manually
            </Button>
          )}
        </div>
      )}
      {loading && <AiShimmer lines={5} />}

      {draft && (
        <div className="space-y-3 rounded-lg border border-ai/40 bg-ai/5 p-4">
          {aiRecordId && <AiBadge label="AI draft — edit before saving" />}
          <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-label="Release notes title" className="font-medium" />
          <div className="space-y-1">
            <span className="text-small font-medium">Highlights (one per line)</span>
            <Textarea value={draft.highlights} onChange={(e) => setDraft({ ...draft, highlights: e.target.value })} rows={3} aria-label="Highlights" />
          </div>
          {draft.sections.map((s, i) => (
            <div key={i} className="space-y-1">
              <div className="flex items-center gap-2">
                <Input
                  value={s.heading}
                  onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((x, k) => (k === i ? { ...x, heading: e.target.value } : x)) })}
                  className="h-7 max-w-60 text-small font-semibold"
                  aria-label="Section heading"
                />
                <Button size="icon-xs" variant="ghost" aria-label={`Remove section ${s.heading}`} onClick={() => setDraft({ ...draft, sections: draft.sections.filter((_, k) => k !== i) })}>
                  <Trash2 />
                </Button>
              </div>
              <Textarea
                value={s.items}
                onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((x, k) => (k === i ? { ...x, items: e.target.value } : x)) })}
                rows={Math.max(2, s.items.split("\n").length)}
                aria-label={`${s.heading} items`}
              />
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, sections: [...draft.sections, { heading: "Other", items: "" }] })}>
            <Plus /> Section
          </Button>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDraft(null)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={save} disabled={pending || !draft.title.trim()}>
              {pending && <Loader2 className="animate-spin" />} Save release notes
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
