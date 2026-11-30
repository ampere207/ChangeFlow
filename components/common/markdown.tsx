import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/** Renders SCI documents. Raw HTML in markdown is not rendered (react-markdown default), so content can't inject scripts. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("cf-prose", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}
