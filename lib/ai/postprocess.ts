/** Guard rails on AI output: only real keys, no duplicates, sane numbers. Pure and tested. */
import type { EvaluationDraft, ImpactSuggest, ReleaseNotes, SimilarCrs } from "./schemas";

export function sanitizeImpact(out: ImpactSuggest, knownKeys: readonly string[], graphKeys: readonly string[], sourceKeys: readonly string[]) {
  const known = new Set(knownKeys);
  const seen = new Set<string>();
  const suggestions = out.suggestions
    .map((s) => ({ ...s, sciKey: s.sciKey.trim().toUpperCase() }))
    .filter((s) => known.has(s.sciKey) && !seen.has(s.sciKey) && seen.add(s.sciKey))
    .map((s) => ({ ...s, inGraph: graphKeys.includes(s.sciKey) || sourceKeys.includes(s.sciKey) }));
  return { suggestions, missedByGraph: suggestions.filter((s) => !s.inGraph).map((s) => s.sciKey) };
}

export function sanitizeEvaluation(out: EvaluationDraft): EvaluationDraft {
  const vals = [out.effortPersonDays.low, out.effortPersonDays.likely, out.effortPersonDays.high].map((v) => Math.max(0.25, Math.round(v * 4) / 4)).sort((a, b) => a - b);
  return {
    ...out,
    effortPersonDays: { low: vals[0]!, likely: vals[1]!, high: vals[2]! },
    testingNeeded: out.testingNeeded.map((t) => t.trim()).filter(Boolean).slice(0, 10),
    alternatives: out.alternatives.map((t) => t.trim()).filter(Boolean).slice(0, 6),
  };
}

export function sanitizeReleaseNotes(out: ReleaseNotes): ReleaseNotes {
  return {
    title: out.title.trim(),
    highlights: out.highlights.map((h) => h.trim()).filter(Boolean).slice(0, 3),
    sections: out.sections.map((s) => ({ ...s, items: s.items.map((i) => i.trim()).filter(Boolean) })).filter((s) => s.items.length > 0),
  };
}

export function sanitizeSimilar(out: SimilarCrs, openNumbers: readonly number[]) {
  const seen = new Set<number>();
  return out.matches.filter((m) => openNumbers.includes(m.crNumber) && !seen.has(m.crNumber) && seen.add(m.crNumber)).slice(0, 3);
}
