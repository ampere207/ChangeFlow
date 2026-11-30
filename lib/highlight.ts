import "server-only";
import { createHighlighter, type Highlighter } from "shiki";
import type { SciType } from "@/lib/core/types";

/** Shiki runs on the server only; the client receives tokens/HTML with dual-theme CSS variables. */
const LANGS = ["typescript", "javascript", "tsx", "sql", "json", "python", "java", "markdown", "yaml"] as const;
export type CodeLang = (typeof LANGS)[number];
const THEMES = { light: "github-light", dark: "github-dark" } as const;

let highlighter: Promise<Highlighter> | null = null;
function getHighlighter() {
  highlighter ??= createHighlighter({ themes: Object.values(THEMES), langs: [...LANGS] });
  return highlighter;
}

/** Code SCIs are highlighted; a `lang:xxx` tag overrides the default per type. */
export function languageFor(type: SciType, tags: readonly string[] = []): CodeLang | null {
  const tag = tags.find((t) => t.startsWith("lang:"))?.slice(5) as CodeLang | undefined;
  if (tag && LANGS.includes(tag)) return tag;
  if (type === "SOURCE") return "typescript";
  if (type === "DATABASE") return "sql";
  return null;
}

export const isDocumentType = (type: SciType) => languageFor(type) === null;

export type Token = { content: string; style?: Record<string, string> };

/** Tokens per line (index 0 = line 1). */
export async function tokenizeLines(code: string, lang: CodeLang): Promise<Token[][]> {
  const h = await getHighlighter();
  const { tokens } = h.codeToTokens(code, { lang, themes: THEMES, defaultColor: false });
  return tokens.map((line) => line.map((t) => ({ content: t.content, style: (t.htmlStyle as Record<string, string> | undefined) ?? undefined })));
}

export async function highlightToHtml(code: string, lang: CodeLang): Promise<string> {
  const h = await getHighlighter();
  return h.codeToHtml(code, { lang, themes: THEMES, defaultColor: false });
}
