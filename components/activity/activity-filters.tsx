"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** One row of filters above the timeline; state lives in the URL so views can be shared. */
export function ActivityFilters({ base, categories, members }: { base: string; categories: { id: string; label: string }[]; members: { id: string; name: string }[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.push(`${base}?${next.toString()}`, { scroll: false });
  };
  const active = ["category", "actor", "from", "to", "q"].some((k) => sp.get(k));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form
        className="relative min-w-56 flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          set("q", q.trim() || null);
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events (Enter)" className="pl-8" aria-label="Search events" />
      </form>
      <Select value={sp.get("category") ?? "all"} onValueChange={(v) => set("category", v === "all" ? null : v)}>
        <SelectTrigger className="w-48" aria-label="Filter by category">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All events</SelectItem>
          {categories.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={sp.get("actor") ?? "all"} onValueChange={(v) => set("actor", v === "all" ? null : v)}>
        <SelectTrigger className="w-40" aria-label="Filter by person">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Everyone</SelectItem>
          {members.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input type="date" value={sp.get("from") ?? ""} onChange={(e) => set("from", e.target.value || null)} className="w-40" aria-label="From date" />
      <Input type="date" value={sp.get("to") ?? ""} onChange={(e) => set("to", e.target.value || null)} className="w-40" aria-label="To date" />
      {active && (
        <Button variant="ghost" size="sm" onClick={() => (setQ(""), router.push(base, { scroll: false }))}>
          <X /> Clear
        </Button>
      )}
    </div>
  );
}
