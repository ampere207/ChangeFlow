import {
  Activity,
  Boxes,
  ClipboardCheck,
  FileBarChart,
  GitPullRequestArrow,
  LayoutDashboard,
  Milestone,
  Network,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: (projectId: string) => string;
  label: string;
  icon: LucideIcon;
  /** Key into the "My queue" badge counts (filled from Phase 3/4). */
  badgeKey?: "changes" | "audits";
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", icon: LayoutDashboard, href: (p) => `/p/${p}` },
  { label: "Items", icon: Boxes, href: (p) => `/p/${p}/items` },
  { label: "Graph", icon: Network, href: (p) => `/p/${p}/graph` },
  { label: "Changes", icon: GitPullRequestArrow, href: (p) => `/p/${p}/changes`, badgeKey: "changes" },
  { label: "Baselines", icon: Milestone, href: (p) => `/p/${p}/baselines` },
  { label: "Audits", icon: ClipboardCheck, href: (p) => `/p/${p}/audits`, badgeKey: "audits" },
  { label: "Activity", icon: Activity, href: (p) => `/p/${p}/activity` },
  { label: "Reports", icon: FileBarChart, href: (p) => `/p/${p}/reports` },
  { label: "Settings", icon: Settings, href: (p) => `/p/${p}/settings` },
];
