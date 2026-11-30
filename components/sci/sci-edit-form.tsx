"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { runAction } from "@/components/common/run-action";
import { saveSciVersion, updateSciDetails } from "@/lib/actions/scis";
import type { SciType } from "@/lib/core/types";
import { ContentEditor, editorModeFor } from "./content-editor";
import { TagInput } from "./tag-input";

type Line = { kind: "main" } | { kind: "branch"; name: string } | { kind: "new" };

export function SciEditForm({
  projectId,
  back,
  sci,
  currentContent,
  branches,
  latestByBranch,
  versions,
}: {
  projectId: string;
  back: string;
  sci: { id: string; key: string; type: SciType; name: string; description: string; tags: string[] };
  currentContent: string;
  branches: string[];
  latestByBranch: Record<string, { id: string; content: string }>;
  versions: { id: string; label: string; content: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(sci.name);
  const [description, setDescription] = useState(sci.description);
  const [tags, setTags] = useState(sci.tags);
  const [line, setLine] = useState<Line>({ kind: "main" });
  const [newBranch, setNewBranch] = useState("");
  const [parentId, setParentId] = useState(versions[0]?.id ?? "");
  const [content, setContent] = useState(currentContent);
  const [summary, setSummary] = useState("");

  const lineValue = line.kind === "branch" ? `b:${line.name}` : line.kind;
  const onLine = (v: string) => {
    if (v === "main") {
      setLine({ kind: "main" });
      setContent(currentContent);
    } else if (v === "new") {
      setLine({ kind: "new" });
      setContent(versions.find((x) => x.id === parentId)?.content ?? currentContent);
    } else {
      const name = v.slice(2);
      setLine({ kind: "branch", name });
      setContent(latestByBranch[name]?.content ?? "");
    }
  };

  const saveDetails = () =>
    start(async () => {
      await runAction(updateSciDetails({ projectId, sciId: sci.id, name, description, tags }), "Details saved");
    });

  const saveVersion = () =>
    start(async () => {
      const branch = line.kind === "main" ? "" : line.kind === "branch" ? line.name : newBranch;
      const data = await runAction(
        saveSciVersion({ projectId, sciId: sci.id, content, changeSummary: summary, branch, parentVersionId: line.kind === "new" ? parentId : undefined }),
      );
      if (data) {
        toast.success(`${sci.key} saved as v${data.version}`);
        router.push(back + "?tab=history");
      }
    });

  return (
    <div className="space-y-6">
      <section className="cf-card space-y-4 p-6" aria-label="Details">
        <h2 className="text-h3">Details</h2>
        <div className="space-y-1.5">
          <Label htmlFor="edit-name">Name</Label>
          <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-description">Description</Label>
          <Textarea id="edit-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2000} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-tags">Tags</Label>
          <TagInput id="edit-tags" value={tags} onChange={setTags} />
        </div>
        <div className="flex justify-end">
          <Button variant="outline" onClick={saveDetails} disabled={pending || name.trim().length < 2}>
            Save details
          </Button>
        </div>
      </section>

      <section className="cf-card space-y-4 p-6" aria-label="New version">
        <h2 className="text-h3">Content → new version</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-line">Save on</Label>
            <Select value={lineValue} onValueChange={onLine}>
              <SelectTrigger id="edit-line" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="main">Main line</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b} value={`b:${b}`}>
                    Variant: {b}
                  </SelectItem>
                ))}
                <SelectItem value="new">New variant…</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {line.kind === "new" && (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-branch">Variant name</Label>
                <Input id="edit-branch" value={newBranch} onChange={(e) => setNewBranch(e.target.value.toLowerCase())} placeholder="mobile-variant" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-parent">Branch from</Label>
                <Select
                  value={parentId}
                  onValueChange={(v) => {
                    setParentId(v);
                    setContent(versions.find((x) => x.id === v)?.content ?? "");
                  }}
                >
                  <SelectTrigger id="edit-parent" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {versions.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        <span className="font-mono">{v.label}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </div>
        <ContentEditor value={content} onChange={setContent} mode={editorModeFor(sci.type)} minRows={22} />
        <div className="space-y-1.5">
          <Label htmlFor="edit-summary">Change summary</Label>
          <Input id="edit-summary" value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What changed and why" maxLength={500} />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => router.push(back)}>
            Cancel
          </Button>
          <Button onClick={saveVersion} disabled={pending || summary.trim().length < 3 || (line.kind === "new" && !newBranch)}>
            {pending ? <Loader2 className="animate-spin" /> : <Save />} Save new version
          </Button>
        </div>
      </section>
    </div>
  );
}
