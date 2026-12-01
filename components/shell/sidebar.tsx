"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Check, ChevronsUpDown, FolderKanban, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { NAV_ITEMS } from "./nav-items";
import { useShell } from "./app-shell";

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { projects, currentProject, queueCounts } = useShell();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 64 : 240 }}
      transition={{ type: "spring", stiffness: 400, damping: 40 }}
      className="sticky top-0 flex h-dvh shrink-0 flex-col border-r border-border bg-sidebar"
      aria-label="Primary"
    >
      <div className={cn("flex h-14 items-center gap-2 px-4", collapsed && "justify-center px-0")}>
        <Link href="/projects" aria-label="ChangeFlow projects">
          <Logo withWordmark={!collapsed} />
        </Link>
      </div>

      {/* Project switcher */}
      <div className={cn("px-3 pb-3", collapsed && "px-2")}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className={cn("h-9 w-full justify-between gap-2 px-2.5", collapsed && "justify-center px-0")}
              aria-label={collapsed ? `Switch project (${currentProject?.name ?? "none"})` : undefined}
            >
              <span className="flex min-w-0 items-center gap-2">
                <FolderKanban className="size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                {!collapsed && <span className="truncate">{currentProject?.name ?? "Select project"}</span>}
              </span>
              {!collapsed && <ChevronsUpDown className="size-3.5 text-muted-foreground" aria-hidden="true" />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel>Projects</DropdownMenuLabel>
            {projects.map((p) => (
              <DropdownMenuItem key={p.id} onSelect={() => router.push(`/p/${p.id}`)}>
                <span className="truncate">{p.name}</span>
                {p.id === currentProject?.id && <Check className="ml-auto size-4 text-primary-ink" aria-hidden="true" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => router.push("/projects")}>
              <Plus className="size-4" aria-hidden="true" /> All projects
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <nav className="flex-1 overflow-y-auto px-3" aria-label="Project">
        {currentProject ? (
          <ul className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const href = item.href(currentProject.id);
              const active = href === `/p/${currentProject.id}` ? pathname === href : pathname.startsWith(href);
              const count = item.badgeKey ? queueCounts[currentProject.id]?.[item.badgeKey] : undefined;
              const link = (
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-9 items-center gap-3 rounded-md px-2.5 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground",
                    active && "text-foreground",
                    collapsed && "justify-center px-0",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active"
                      className="absolute inset-0 rounded-md bg-sidebar-accent"
                      transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    />
                  )}
                  <item.icon className={cn("relative size-4 shrink-0", active && "text-primary-ink")} aria-hidden="true" />
                  {!collapsed && <span className="relative flex-1 truncate">{item.label}</span>}
                  {!!count && (
                    <span
                      className={cn(
                        "relative rounded-full bg-primary/15 px-1.5 font-mono text-[11px] text-primary-ink tabular",
                        collapsed && "absolute top-1 right-1 px-1 text-[9px]",
                      )}
                      aria-label={`${count} waiting on you`}
                    >
                      {count}
                    </span>
                  )}
                </Link>
              );
              return (
                <li key={item.label}>
                  {collapsed ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{link}</TooltipTrigger>
                      <TooltipContent side="right">{item.label}</TooltipContent>
                    </Tooltip>
                  ) : (
                    link
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          !collapsed && <p className="px-2.5 py-2 text-small text-muted-foreground">Pick a project to see its navigation.</p>
        )}
      </nav>

      <div className={cn("border-t border-border p-3", collapsed && "flex justify-center p-2")}>
        <Button
          variant="ghost"
          size={collapsed ? "icon" : "default"}
          className={cn(!collapsed && "w-full justify-start gap-2 text-muted-foreground")}
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          {!collapsed && "Collapse"}
        </Button>
      </div>
    </motion.aside>
  );
}
