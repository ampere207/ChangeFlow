"use client";

import { useState } from "react";
import { Eye, Pencil } from "lucide-react";
import { Markdown } from "@/components/common/markdown";
import { cn } from "@/lib/utils";

/** Built-in editor: markdown with preview for documents, monospace for code (spec §5.1). */
export function ContentEditor({
  value,
  onChange,
  mode,
  id,
  minRows = 18,
}: {
  value: string;
  onChange: (v: string) => void;
  mode: "document" | "code";
  id?: string;
  minRows?: number;
}) {
  const [tab, setTab] = useState<"write" | "preview">("write");
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Tab" || mode !== "code" || e.shiftKey) return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart: s, selectionEnd: end } = el;
    onChange(value.slice(0, s) + "  " + value.slice(end));
    requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
  };
  return (
    <div className="overflow-hidden rounded-lg border border-input focus-within:border-primary">
      <div className="flex items-center gap-1 border-b border-border bg-surface-2 px-2 py-1">
        <span className="mr-auto text-small text-muted-foreground">{mode === "code" ? "Code (Tab inserts spaces)" : "Markdown"}</span>
        {mode === "document" &&
          (["write", "preview"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-small",
                tab === t ? "bg-background text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t === "write" ? <Pencil className="size-3" /> : <Eye className="size-3" />}
              {t === "write" ? "Write" : "Preview"}
            </button>
          ))}
      </div>
      {tab === "preview" && mode === "document" ? (
        <div className="min-h-80 bg-background p-4">{value.trim() ? <Markdown>{value}</Markdown> : <p className="text-muted-foreground">Nothing to preview.</p>}</div>
      ) : (
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          rows={minRows}
          spellCheck={mode === "document"}
          className={cn(
            "block w-full resize-y bg-background p-4 outline-none",
            mode === "code" ? "font-mono text-[12.5px] leading-relaxed" : "text-body",
          )}
          style={{ tabSize: 2 }}
        />
      )}
    </div>
  );
}

export const editorModeFor = (type: string): "document" | "code" => (type === "SOURCE" || type === "DATABASE" ? "code" : "document");
