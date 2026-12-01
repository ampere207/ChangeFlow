/**
 * Demo seed — "CampusConnect" (spec §10).
 * Phase 0: users, project, memberships.
 * Phase 2: SCIs with 2–4 versions each (one variant branch), dependencies, both baselines, key counters,
 *          and back-dated activity events.
 * Phase 3: change requests CR-008…CR-021, replayed through the real change-control services (EXECUTION_PLAN D12).
 *
 * Re-runnable: users are upserted (password reset to the demo password) and the CampusConnect project is
 * recreated from scratch.
 * Other projects are never touched.
 */
import type { PrismaClient, User } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEMO_PASSWORD, DEMO_USERS } from "../../lib/demo";
import { CC_DEPENDENCIES, CC_SCIS, type CcSciId } from "../../lib/core/fixtures/campusconnect";
import { findAnyCycle } from "../../lib/core/impact";
import { compareVersions, parseVersion } from "../../lib/core/versioning";
import { SCI_KEY_PREFIX } from "../../lib/core/types";
import { CC_BASELINES, CC_CONTENT } from "./campusconnect-content";
import { seedChanges } from "./campusconnect-changes";

export const DEMO_PROJECT_NAME = "CampusConnect";
const PROJECT_NAME = DEMO_PROJECT_NAME;

/**
 * Recreate the CampusConnect demo project. Used by `npm run db:seed` and by the in-app
 * "Load demo data" action. `extraAdminUserId` also makes that user an admin of the demo project.
 */
export async function seedCampusConnect(prisma: PrismaClient, opts: { extraAdminUserId?: string } = {}) {
  const NOW = new Date();
  /** `day` days ago, at a working-hours time that varies by `slot` so events don't collide. */
  const daysAgo = (day: number, slot = 0) => {
    const d = new Date(NOW.getTime() - day * 86_400_000);
    d.setHours(10 + (slot % 7), (slot * 13) % 60, 0, 0);
    return d;
  };

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const users: Record<string, User> = {};
  for (const u of DEMO_USERS) {
    users[u.key] = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, avatarColor: u.avatarColor, passwordHash },
      create: { name: u.name, email: u.email, avatarColor: u.avatarColor, passwordHash },
    });
  }

  await prisma.project.deleteMany({ where: { name: PROJECT_NAME } });
  const project = await prisma.project.create({
    data: {
      name: PROJECT_NAME,
      description: "College event management app — events, registrations, payments and notifications.",
      createdAt: daysAgo(45),
      members: {
        create: [
          ...DEMO_USERS.map((u) => ({ userId: users[u.key]!.id, roles: u.roles })),
          ...(opts.extraAdminUserId && !Object.values(users).some((u) => u.id === opts.extraAdminUserId) ? [{ userId: opts.extraAdminUserId, roles: ["ADMIN" as const] }] : []),
        ],
      },
    },
  });
  const projectId = project.id;
  const event = (data: { actor: string; type: string; entityType: string; entityId: string; summary: string; at: Date; meta?: object }) =>
    prisma.activityEvent.create({
      data: {
        projectId,
        actorId: users[data.actor]!.id,
        type: data.type,
        entityType: data.entityType,
        entityId: data.entityId,
        summary: data.summary,
        meta: data.meta ?? {},
        createdAt: data.at,
      },
    });

  await event({ actor: "asha", type: "project.created", entityType: "PROJECT", entityId: projectId, summary: `Asha created project ${PROJECT_NAME}`, at: daysAgo(45) });

  // ── SCIs and versions ──────────────────────────────────────────────────────
  const sciIds = {} as Record<CcSciId, string>;
  const versionIds = {} as Record<CcSciId, Map<string, { id: string; createdAt: Date }>>;
  let slot = 0;
  for (const meta of CC_SCIS) {
    const seed = CC_CONTENT.find((c) => c.id === meta.id)!;
    const first = seed.versions[0]!;
    const sci = await prisma.sci.create({
      data: {
        projectId,
        key: meta.key,
        name: meta.name,
        type: meta.type,
        description: seed.description,
        tags: seed.tags,
        ownerId: users[seed.owner]!.id,
        createdAt: daysAgo(first.day, slot),
      },
    });
    sciIds[meta.id] = sci.id;
    const byLabel = new Map<string, { id: string; createdAt: Date }>();
    versionIds[meta.id] = byLabel;
    let lastMain: string | null = null;
    for (const v of seed.versions) {
      const at = daysAgo(v.day, ++slot);
      const parentLabel = v.parent ?? lastMain;
      const { major, minor } = parseVersion(v.version);
      const created = await prisma.sciVersion.create({
        data: {
          sciId: sci.id,
          version: v.version,
          major,
          minor,
          branch: v.branch ?? null,
          content: v.content,
          changeSummary: v.summary,
          authorId: users[v.author]!.id,
          parentVersionId: parentLabel ? byLabel.get(parentLabel)!.id : null,
          createdAt: at,
        },
      });
      const label = v.branch ? `${v.version}@${v.branch}` : v.version;
      byLabel.set(label, { id: created.id, createdAt: at });
      if (!v.branch) lastMain = v.version;
      await event({
        actor: v.author,
        type: v === first ? "sci.registered" : "sci.version_saved",
        entityType: v === first ? "SCI" : "VERSION",
        entityId: v === first ? sci.id : created.id,
        summary:
          v === first
            ? `${users[v.author]!.name} registered ${meta.key} ${meta.name}`
            : `${users[v.author]!.name} saved ${meta.key} v${v.version}${v.branch ? ` (${v.branch})` : ""}: ${v.summary}`,
        at,
        meta: { key: meta.key, version: v.version, branch: v.branch ?? null },
      });
    }
    await prisma.sci.update({ where: { id: sci.id }, data: { currentVersionId: byLabel.get(lastMain!)!.id, status: "UNDER_REVIEW" } });
  }

  // ── Key counters so new registrations continue the sequence ───────────────
  const counters = new Map<string, number>();
  for (const s of CC_SCIS) {
    const prefix = SCI_KEY_PREFIX[s.type];
    counters.set(prefix, Math.max(counters.get(prefix) ?? 0, Number(s.key.slice(prefix.length + 1))));
  }
  await prisma.keyCounter.createMany({ data: [...counters].map(([scope, value]) => ({ projectId, scope, value })) });

  // ── Dependencies (insertion order matters for deterministic cycle paths) ──
  if (findAnyCycle(CC_DEPENDENCIES)) throw new Error("Seed dependency graph has a cycle");
  const depBase = daysAgo(38).getTime();
  for (const [i, d] of CC_DEPENDENCIES.entries()) {
    const at = new Date(depBase + i * 60_000);
    const dep = await prisma.dependency.create({ data: { fromSciId: sciIds[d.from], toSciId: sciIds[d.to], type: d.type, createdAt: at } });
    if (i % 4 === 0) {
      const fromKey = CC_SCIS.find((s) => s.id === d.from)!.key;
      const toKey = CC_SCIS.find((s) => s.id === d.to)!.key;
      await event({
        actor: "meera",
        type: "dependency.added",
        entityType: "DEPENDENCY",
        entityId: dep.id,
        summary: `Meera recorded that ${fromKey} depends on ${toKey}`,
        at,
        meta: { from: fromKey, to: toKey, type: d.type },
      });
    }
  }

  // ── Baselines ──────────────────────────────────────────────────────────────
  for (const b of CC_BASELINES) {
    const at = daysAgo(b.day, 3);
    const baseline = await prisma.baseline.create({
      data: { projectId, name: b.name, description: b.description, createdById: users.vikram!.id, createdAt: at },
    });
    for (const id of b.items) {
      // latest main-line version saved before the baseline
      const candidates = [...versionIds[id].entries()].filter(([label, v]) => !label.includes("@") && v.createdAt <= at);
      const [, version] = candidates.sort(([a], [b2]) => compareVersions(b2, a))[0]!;
      await prisma.baselineItem.create({ data: { baselineId: baseline.id, sciId: sciIds[id], versionId: version.id } });
      await prisma.sci.update({ where: { id: sciIds[id] }, data: { status: "BASELINED" } });
    }
    await event({
      actor: "vikram",
      type: "baseline.created",
      entityType: "BASELINE",
      entityId: baseline.id,
      summary: `Vikram created baseline "${b.name}" freezing ${b.items.length} SCI(s)`,
      at,
      meta: { keys: b.items.map((i) => CC_SCIS.find((s) => s.id === i)!.key) },
    });
  }

  // ── Change requests (replayed through lib/services so every rule is respected) ──
  const steps = await seedChanges({
    prisma,
    projectId,
    users,
    roles: Object.fromEntries(DEMO_USERS.map((u) => [u.key, u.roles])),
    sciIds,
    now: NOW,
  });

  const counts = await Promise.all([
    prisma.sci.count({ where: { projectId } }),
    prisma.sciVersion.count({ where: { sci: { projectId } } }),
    prisma.dependency.count({ where: { from: { projectId } } }),
    prisma.activityEvent.count({ where: { projectId } }),
    prisma.changeRequest.count({ where: { projectId } }),
  ]);
  return {
    projectId,
    summary:
      `Seeded ${DEMO_USERS.length} users and "${PROJECT_NAME}": ${counts[0]} SCIs, ${counts[1]} versions, ${counts[2]} dependencies, ` +
      `${CC_BASELINES.length} baselines, ${counts[4]} change requests (${steps} lifecycle steps), ${counts[3]} activity events. Password: ${DEMO_PASSWORD}`,
  };
}
