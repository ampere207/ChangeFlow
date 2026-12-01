import { prisma } from "@/lib/db";
import { getActor, getCurrentUser } from "@/lib/session";

/** Data for the ⌘K palette: every SCI and CR in the project (members only). */
export async function GET(_req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await params;
  if (!(await getActor(projectId, user.id))) return Response.json({ error: "Not found" }, { status: 404 });
  const [scis, crs] = await Promise.all([
    prisma.sci.findMany({ where: { projectId }, select: { id: true, key: true, name: true, type: true }, orderBy: { key: "asc" } }),
    prisma.changeRequest.findMany({ where: { projectId }, select: { id: true, number: true, title: true, status: true }, orderBy: { number: "desc" } }),
  ]);
  return Response.json({ scis, crs }, { headers: { "Cache-Control": "private, no-store" } });
}
