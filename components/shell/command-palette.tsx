"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { FilePlus2, FolderKanban, GitPullRequestArrow, Moon, Plus } from "lucide-react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from "@/components/ui/command";
import { SciTypeIcon } from "@/components/sci/sci-type-icon";
import { formatCrNumber, type CrStatus, type SciType } from "@/lib/core/types";
import { CR_STATUS_META } from "@/lib/design/tokens";
import { NAV_ITEMS } from "./nav-items";
import type { ShellProject } from "./app-shell";

interface PaletteData {
  scis: { id: string; key: string; name: string; type: SciType }[];
  crs: { id: string; number: number; title: string; status: CrStatus }[];
}

/** ⌘K / Ctrl+K: jump to any SCI or CR by key and run common actions (spec §8). */
export function CommandPalette({
  open,
  onOpenChange,
  project,
  projects,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project: ShellProject | null;
  projects: ShellProject[];
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [data, setData] = useState<PaletteData | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !project || loadedFor === project.id) return;
    let cancelled = false;
    fetch(`/api/projects/${project.id}/palette`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PaletteData | null) => {
        if (!cancelled && d) {
          setData(d);
          setLoadedFor(project.id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, project, loadedFor]);

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };
  const p = project ? `/p/${project.id}` : null;
  const ready = data && loadedFor === project?.id;

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Command palette" description="Jump to an item or change request, or run an action">
      <Command loop>
        <CommandInput placeholder={project ? "Type a key (CR-014, SCI-SRC-002), a name or an action…" : "Search projects and actions…"} />
        <CommandList className="max-h-[60vh]">
          <CommandEmpty>No matches.</CommandEmpty>
          {p && (
            <CommandGroup heading="Actions">
              <CommandItem value="new change request submit cr" onSelect={() => go(`${p}/changes/new`)}>
                <Plus /> New change request
              </CommandItem>
              <CommandItem value="register sci configuration item new" onSelect={() => go(`${p}/items/new`)}>
                <FilePlus2 /> Register SCI
              </CommandItem>
              <CommandItem
                value="toggle theme dark light"
                onSelect={() => {
                  setTheme(resolvedTheme === "light" ? "dark" : "light");
                  onOpenChange(false);
                }}
              >
                <Moon /> Toggle theme
              </CommandItem>
            </CommandGroup>
          )}
          {p && (
            <CommandGroup heading="Go to">
              {NAV_ITEMS.map((n) => (
                <CommandItem key={n.label} value={`go ${n.label}`} onSelect={() => go(n.href(project!.id))}>
                  <n.icon /> {n.label}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {ready && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Change requests">
                {data.crs.map((c) => (
                  <CommandItem key={c.id} value={`${formatCrNumber(c.number)} ${c.title}`} onSelect={() => go(`${p}/changes/${c.id}`)}>
                    <GitPullRequestArrow />
                    <span className="font-mono">{formatCrNumber(c.number)}</span>
                    <span className="truncate">{c.title}</span>
                    <CommandShortcut className="tracking-normal">{CR_STATUS_META[c.status].label}</CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandGroup heading="Configuration items">
                {data.scis.map((s) => (
                  <CommandItem key={s.id} value={`${s.key} ${s.name}`} onSelect={() => go(`${p}/items/${s.id}`)}>
                    <SciTypeIcon type={s.type} boxed={false} />
                    <span className="font-mono">{s.key}</span>
                    <span className="truncate">{s.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
          <CommandSeparator />
          <CommandGroup heading="Projects">
            {projects.map((pr) => (
              <CommandItem key={pr.id} value={`project ${pr.name}`} onSelect={() => go(`/p/${pr.id}`)}>
                <FolderKanban /> {pr.name}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
