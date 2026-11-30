"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { runAction } from "@/components/common/run-action";
import { createSci } from "@/lib/actions/scis";
import { SCI_KEY_PREFIX, SCI_TYPES, type SciType } from "@/lib/core/types";
import { SCI_TYPE_META } from "@/lib/design/tokens";
import { ContentEditor, editorModeFor } from "./content-editor";
import { SciTypeIcon } from "./sci-type-icon";
import { TagInput } from "./tag-input";

export function SciRegisterForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [type, setType] = useState<SciType>("REQUIREMENTS");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [content, setContent] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const data = await runAction(createSci({ projectId, type, name, description, tags, content }));
      if (data) {
        toast.success(`${data.key} registered at v1.0`);
        router.push(`/p/${projectId}/items/${data.id}`);
      }
    });
  };

  return (
    <form onSubmit={submit} className="cf-card space-y-5 p-6">
      <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor="sci-type">Type</Label>
          <Select value={type} onValueChange={(v) => setType(v as SciType)}>
            <SelectTrigger id="sci-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCI_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  <SciTypeIcon type={t} boxed={false} /> {SCI_TYPE_META[t].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-small text-muted-foreground">
            Key will be <span className="font-mono">{SCI_KEY_PREFIX[type]}-###</span>
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sci-name">Name</Label>
          <Input id="sci-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} placeholder="e.g. Payment module" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sci-description">Description</Label>
        <Textarea id="sci-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2000} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sci-tags">Tags</Label>
        <TagInput id="sci-tags" value={tags} onChange={setTags} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sci-content">Initial content</Label>
        <ContentEditor id="sci-content" value={content} onChange={setContent} mode={editorModeFor(type)} />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || name.trim().length < 2}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          Register as draft
        </Button>
      </div>
    </form>
  );
}
