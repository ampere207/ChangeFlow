"use client";

import { useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function BaselineComparePicker({ base, value, options }: { base: string; value: string; options: { id: string; name: string }[] }) {
  const router = useRouter();
  if (options.length === 0) return null;
  return (
    <Select value={value} onValueChange={(v) => router.push(`${base}?compare=${v}`, { scroll: false })}>
      <SelectTrigger className="w-64" aria-label="Baseline to compare with">
        <SelectValue placeholder="Choose a baseline" />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
