import { requireProjectAccess } from "@/lib/session";

/** Non-members get a 404 for every page under /p/[projectId]. */
export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  await requireProjectAccess(projectId);
  return children;
}
