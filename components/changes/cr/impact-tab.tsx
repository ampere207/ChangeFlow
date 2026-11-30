import Link from "next/link";
import { Network, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SciTypeIcon } from "@/components/sci/sci-type-icon";
import type { SciType } from "@/lib/core/types";

export function ImpactTab({
  projectId,
  related,
  impacted,
  countsByLevel,
  confirmed,
}: {
  projectId: string;
  related: { id: string; key: string; name: string }[];
  impacted: { id: string; key: string; name: string; type: SciType; level: number; path: string[] }[];
  countsByLevel: Record<number, number>;
  confirmed: string[] | null;
}) {
  const levels = Object.keys(countsByLevel).map(Number).sort((a, b) => a - b);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section className="cf-card space-y-4 p-5" aria-label="Graph-based impact">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-h3">Graph-based impact</h2>
          {related.length > 0 && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/p/${projectId}/graph?simulate=${related.map((r) => r.id).join(",")}`}>
                <Network /> Simulate on graph
              </Link>
            </Button>
          )}
        </div>
        {related.length === 0 ? (
          <p className="text-muted-foreground">The requester didn&apos;t name any related SCIs. The evaluator picks the affected items on the Evaluation tab.</p>
        ) : (
          <>
            <p className="text-muted-foreground">
              Starting from <span className="font-mono text-foreground">{related.map((r) => r.key).join(", ")}</span>, following “depends on” links backwards:{" "}
              <strong className="text-foreground tabular">{impacted.length}</strong> other item{impacted.length === 1 ? "" : "s"} may be affected.
            </p>
            {levels.map((l) => (
              <div key={l}>
                <h3 className="mb-1 text-small font-medium text-muted-foreground">
                  Level {l} · {l === 1 ? "direct" : "indirect"} ({countsByLevel[l]})
                </h3>
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {impacted
                    .filter((i) => i.level === l)
                    .map((i) => (
                      <li key={i.id} className="flex items-center gap-3 px-3 py-2">
                        <SciTypeIcon type={i.type} />
                        <Link href={`/p/${projectId}/items/${i.id}`} className="font-mono hover:text-primary">
                          {i.key}
                        </Link>
                        <span className="truncate text-muted-foreground">{i.name}</span>
                        <span className="ml-auto hidden font-mono text-[11px] text-muted-foreground md:block">{i.path.join(" → ")}</span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </>
        )}
        {confirmed && (
          <p className="rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-small">
            Evaluator confirmed: <span className="font-mono">{confirmed.join(", ")}</span>
          </p>
        )}
      </section>
      <aside className="h-fit space-y-2 rounded-xl border border-dashed border-ai/50 bg-ai/5 p-4" aria-label="AI impact suggestions">
        <h2 className="flex items-center gap-2 text-h3 text-ai">
          <Sparkles className="size-4" aria-hidden="true" /> AI impact suggestions
        </h2>
        <p className="text-small text-muted-foreground">
          Arrives in Phase 5: the assistant flags items the dependency graph can&apos;t see (for example the user manual). Suggestions stay drafts until the evaluator accepts them.
        </p>
      </aside>
    </div>
  );
}
