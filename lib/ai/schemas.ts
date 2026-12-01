/**
 * Output schemas for the AI features (spec §6). Kept to plain objects/arrays/enums so they map
 * cleanly onto structured-output JSON Schema; extra limits (max items, known keys) are enforced after.
 */
import { z } from "zod";

export const impactSuggestSchema = z.object({
  suggestions: z.array(
    z.object({
      sciKey: z.string().describe("Key of an SCI from the provided list, e.g. SCI-MAN-001"),
      confidence: z.enum(["high", "medium", "low"]),
      reason: z.string().describe("One sentence: why this item is likely affected"),
    }),
  ),
  missedByGraph: z.array(z.string()).describe("Keys of suggested SCIs that the graph-based impact did NOT include"),
});
export type ImpactSuggest = z.infer<typeof impactSuggestSchema>;

export const evaluationDraftSchema = z.object({
  effortPersonDays: z.object({ low: z.number(), likely: z.number(), high: z.number() }),
  riskLevel: z.enum(["low", "medium", "high"]),
  riskDescription: z.string(),
  impactSummary: z.string(),
  testingNeeded: z.array(z.string()),
  alternatives: z.array(z.string()),
});
export type EvaluationDraft = z.infer<typeof evaluationDraftSchema>;

export const RELEASE_HEADINGS = ["New features", "Improvements", "Bug fixes", "Other"] as const;
export const releaseNotesSchema = z.object({
  title: z.string(),
  highlights: z.array(z.string()),
  sections: z.array(z.object({ heading: z.enum(RELEASE_HEADINGS), items: z.array(z.string()) })),
});
export type ReleaseNotes = z.infer<typeof releaseNotesSchema>;

export const diffSummarySchema = z.object({
  summary: z.string(),
  keyChanges: z.array(z.string()),
  possibleSideEffects: z.array(z.string()),
});
export type DiffSummary = z.infer<typeof diffSummarySchema>;

export const similarCrsSchema = z.object({
  matches: z.array(z.object({ crNumber: z.number().int().describe("Number of an existing CR from the list, e.g. 14 for CR-014"), reason: z.string() })),
});
export type SimilarCrs = z.infer<typeof similarCrsSchema>;
