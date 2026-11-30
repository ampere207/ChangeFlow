"use client";

import { useRouter } from "next/navigation";
import { ArrowLeftRight, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function CompareBar({
  base,
  fromId,
  toId,
  options,
}: {
  base: string;
  fromId: string;
  toId: string;
  options: { id: string; label: string; summary: string }[];
}) {
  const router = useRouter();
  const go = (from: string, to: string) => router.push(`${base}?tab=compare&from=${from}&to=${to}`, { scroll: false });
  const pick = (value: string, onChange: (v: string) => void, label: string) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-64" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            <span className="font-mono">{o.label}</span>
            <span className="max-w-40 truncate text-muted-foreground">{o.summary}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      {pick(fromId, (v) => go(v, toId), "Base version")}
      <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
      {pick(toId, (v) => go(fromId, v), "Compared version")}
      <Button variant="ghost" size="sm" onClick={() => go(toId, fromId)}>
        <ArrowLeftRight /> Swap
      </Button>
    </div>
  );
}
