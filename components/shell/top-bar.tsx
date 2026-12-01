"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, LogOut, Moon, Search, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/common/user-avatar";
import { signOutAction } from "@/lib/actions/auth";
import { NAV_ITEMS } from "./nav-items";
import { NotificationBell } from "./notification-bell";
import { RoleChips } from "./role-chips";
import { useShell } from "./app-shell";

/** Detail pages are keyed by database ids; show the page title's key instead (e.g. "CR-012"). */
function useDetailLabel(pathname: string) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    setLabel(null);
    const read = () => {
      const t = document.title.split(" · ")[0] ?? "";
      const key = /^(CR-\d+|SCI-[A-Z]+-\d+)/.exec(t)?.[1];
      setLabel(key ?? (t && t !== "ChangeFlow" ? t : null));
    };
    read();
    const obs = new MutationObserver(read);
    const head = document.querySelector("head");
    if (head) obs.observe(head, { subtree: true, childList: true, characterData: true });
    return () => obs.disconnect();
  }, [pathname]);
  return label;
}

function Breadcrumb() {
  const { currentProject } = useShell();
  const pathname = usePathname();
  const detail = useDetailLabel(pathname);
  const crumbs: { label: string; href?: string }[] = [{ label: "Projects", href: "/projects" }];
  if (currentProject) {
    const base = `/p/${currentProject.id}`;
    crumbs.push({ label: currentProject.name, href: base });
    const rest = pathname.slice(base.length).split("/").filter(Boolean);
    const section = NAV_ITEMS.find((n) => n.href(currentProject.id) === `${base}/${rest[0]}`);
    if (section) crumbs.push({ label: section.label, href: `${base}/${rest[0]}` });
    if (rest[1]) crumbs.push({ label: rest[1] === "new" ? "New" : (detail ?? "…") });
  }
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-muted-foreground">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={i} className="flex min-w-0 items-center gap-1">
              {i > 0 && <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />}
              {c.href && !last ? (
                <Link href={c.href} className="truncate hover:text-foreground">
                  {c.label}
                </Link>
              ) : (
                <span className="truncate text-foreground" aria-current={last ? "page" : undefined}>
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = !mounted || resolvedTheme !== "light";
  return (
    <Button variant="ghost" size="icon" onClick={() => setTheme(dark ? "light" : "dark")} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

export function TopBar() {
  const { user, openPalette } = useShell();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/80 px-6 backdrop-blur lg:px-8">
      <Breadcrumb />
      <div className="ml-auto flex items-center gap-1.5">
        <Button
          variant="outline"
          className="hidden h-8 gap-2 px-2.5 text-muted-foreground md:inline-flex"
          title="Search and commands (Ctrl K)"
          aria-keyshortcuts="Control+K Meta+K"
          onClick={openPalette}
        >
          <Search className="size-3.5" aria-hidden="true" />
          <span>Search…</span>
          <kbd className="rounded border border-border bg-surface-2 px-1.5 font-mono text-[10px]">Ctrl K</kbd>
        </Button>
        <RoleChips />
        <NotificationBell />
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu">
              <UserAvatar name={user.name} color={user.avatarColor} size={28} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="space-y-0.5">
              <div className="font-medium text-foreground">{user.name}</div>
              <div className="truncate text-small font-normal text-muted-foreground">{user.email}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/projects">All projects</Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void signOutAction()}>
              <LogOut className="size-4" aria-hidden="true" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
