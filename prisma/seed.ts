/**
 * Demo seed — "CampusConnect" (spec §10).
 * Phase 0: users, project and memberships. SCIs, versions, baselines, CRs and activity
 * are added in Phase 3 by replaying each CR's lifecycle through lib/core (EXECUTION_PLAN D12).
 *
 * Re-runnable: users are upserted and the CampusConnect project is recreated from scratch.
 * Other projects are never touched.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEMO_PASSWORD, DEMO_USERS } from "../lib/demo";

const prisma = new PrismaClient();
const PROJECT_NAME = "CampusConnect";

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const users = Object.fromEntries(
    await Promise.all(
      DEMO_USERS.map(async (u) => {
        const user = await prisma.user.upsert({
          where: { email: u.email },
          update: { name: u.name, avatarColor: u.avatarColor, passwordHash },
          create: { name: u.name, email: u.email, avatarColor: u.avatarColor, passwordHash },
        });
        return [u.key, user] as const;
      }),
    ),
  );

  await prisma.project.deleteMany({ where: { name: PROJECT_NAME } });
  const project = await prisma.project.create({
    data: {
      name: PROJECT_NAME,
      description: "College event management app — events, registrations, payments and notifications.",
      members: { create: DEMO_USERS.map((u) => ({ userId: users[u.key]!.id, roles: u.roles })) },
    },
  });

  await prisma.activityEvent.create({
    data: {
      projectId: project.id,
      actorId: users.asha!.id,
      type: "project.created",
      entityType: "PROJECT",
      entityId: project.id,
      summary: `Asha created project ${PROJECT_NAME}`,
    },
  });

  console.log(`Seeded ${DEMO_USERS.length} users and project "${PROJECT_NAME}" (${project.id}). Password: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
