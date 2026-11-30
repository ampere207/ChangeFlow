import { PrismaClient, type Role } from "@prisma/client";
import type { ServiceCtx } from "@/lib/services/context";
import * as svc from "@/lib/services/change-control";

export const prisma = new PrismaClient();

export type Who = "admin" | "req" | "dev" | "dev2" | "rev" | "devrev" | "cca" | "aud";
const ROLES: Record<Who, Role[]> = {
  admin: ["ADMIN"],
  req: ["REQUESTER"],
  dev: ["DEVELOPER"],
  dev2: ["DEVELOPER"],
  rev: ["REVIEWER"],
  devrev: ["DEVELOPER", "REVIEWER"],
  cca: ["CCA"],
  aud: ["AUDITOR"],
};

export interface World {
  projectId: string;
  users: Record<Who, { id: string; name: string }>;
  sci: { a: string; b: string; c: string; draft: string };
}

/** Fresh project: users for every role, three baselined SCIs (B and C depend on A) and one draft. */
export async function makeWorld(): Promise<World> {
  const tag = Math.random().toString(36).slice(2, 8);
  const project = await prisma.project.create({ data: { name: `Test ${tag}` } });
  const users = {} as World["users"];
  for (const who of Object.keys(ROLES) as Who[]) {
    const u = await prisma.user.create({ data: { name: who, email: `${who}-${tag}@test.dev`, passwordHash: "x" } });
    await prisma.projectMember.create({ data: { projectId: project.id, userId: u.id, roles: ROLES[who] } });
    users[who] = { id: u.id, name: who };
  }
  const mk = async (key: string, status: "BASELINED" | "DRAFT") => {
    const sci = await prisma.sci.create({ data: { projectId: project.id, key, name: key, type: "SOURCE", ownerId: users.dev.id, status } });
    const v = await prisma.sciVersion.create({ data: { sciId: sci.id, version: "1.0", major: 1, minor: 0, content: `// ${key}\n`, changeSummary: "init", authorId: users.dev.id } });
    await prisma.sci.update({ where: { id: sci.id }, data: { currentVersionId: v.id } });
    return { id: sci.id, versionId: v.id };
  };
  const a = await mk("SCI-SRC-001", "BASELINED");
  const b = await mk("SCI-SRC-002", "BASELINED");
  const c = await mk("SCI-SRC-003", "BASELINED");
  const d = await mk("SCI-SRC-004", "DRAFT");
  await prisma.dependency.createMany({
    data: [
      { fromSciId: b.id, toSciId: a.id, type: "USES" },
      { fromSciId: c.id, toSciId: a.id, type: "USES" },
    ],
  });
  await prisma.baseline.create({
    data: {
      projectId: project.id,
      name: "BL",
      createdById: users.cca.id,
      items: { create: [a, b, c].map((s) => ({ sciId: s.id, versionId: s.versionId })) },
    },
  });
  return { projectId: project.id, users, sci: { a: a.id, b: b.id, c: c.id, draft: d.id } };
}

/** Run a service as `who` in its own transaction (like a server action would). */
export function as<T>(w: World, who: Who, fn: (ctx: ServiceCtx) => Promise<T>): Promise<T> {
  return prisma.$transaction((tx) => fn({ tx, projectId: w.projectId, user: w.users[who], actor: { id: w.users[who].id, roles: ROLES[who] }, now: new Date() }));
}

export const status = async (crId: string) => (await prisma.changeRequest.findUniqueOrThrow({ where: { id: crId } })).status;
export const taskFor = async (crId: string, sciId: string) => (await prisma.ecoTask.findFirstOrThrow({ where: { eco: { crId }, sciId } })).id;
export const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

/** Drive a CR to IN_PROGRESS with an ECO on SCI A (assigned to `assignee`). */
export async function toInProgress(w: World, opts: { assignee?: Who; scis?: string[]; affected?: string[] } = {}) {
  const scis = opts.scis ?? [w.sci.a];
  const { id } = await as(w, "req", (c) => svc.createChangeRequest(c, { title: "Change A", description: "Change item A please", reason: "Needed now", type: "CORRECTIVE", priority: "HIGH", relatedSciIds: [w.sci.a] }));
  await as(w, "dev", (c) => svc.startEvaluation(c, id));
  await as(w, "dev", (c) =>
    svc.submitEvaluation(c, id, { affectedSciIds: opts.affected ?? [...scis], effortDays: 1, riskLevel: "LOW", riskDescription: "small", impactSummary: "A only" }),
  );
  await as(w, "cca", (c) =>
    svc.approveAndIssueEco(
      c,
      id,
      "ok",
      scis.map((s) => ({ sciId: s, assigneeId: w.users[opts.assignee ?? "dev"].id, description: "do it", dueDate: inDays(3) })),
    ),
  );
  return id;
}
