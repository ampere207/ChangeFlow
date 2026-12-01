"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { Role } from "@/lib/core/types";
import type { SessionUser } from "@/lib/session";
import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";
import { CommandPalette } from "./command-palette";

export interface ShellProject {
  id: string;
  name: string;
  roles: Role[];
}
export interface ShellNotification {
  id: string;
  title: string;
  link: string;
  read: boolean;
  createdAt: string;
}
export interface ShellData {
  user: SessionUser;
  projects: ShellProject[];
  notifications: ShellNotification[];
  unreadCount: number;
  queueCounts: Record<string, Partial<Record<"changes" | "audits", number>>>;
  /** ANTHROPIC_API_KEY configured — AI buttons are disabled otherwise. */
  aiEnabled: boolean;
}

const ShellContext = createContext<(ShellData & { currentProject: ShellProject | null; openPalette: () => void }) | null>(null);

export function useShell() {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside <AppShell>");
  return ctx;
}

const COLLAPSE_KEY = "cf.sidebar.collapsed";

export function AppShell({ data, children }: { data: ShellData; children: React.ReactNode }) {
  const params = useParams<{ projectId?: string }>();
  const currentProject = data.projects.find((p) => p.id === params.projectId) ?? null;
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(COLLAPSE_KEY);
      setCollapsed(saved === null ? window.innerWidth < 1024 : saved === "1");
    } catch {}
  }, []);
  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });

  return (
    <ShellContext.Provider value={{ ...data, currentProject, openPalette: () => setPaletteOpen(true) }}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <div className="flex min-h-dvh">
        <Sidebar collapsed={collapsed} onToggle={toggle} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main id="main" className="flex-1 px-6 py-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} project={currentProject} projects={data.projects} />
    </ShellContext.Provider>
  );
}
