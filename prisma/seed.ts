/** `npm run db:seed` — recreates the CampusConnect demo project (spec §10). See seed-data/seed-campusconnect.ts. */
import { PrismaClient } from "@prisma/client";
import { seedCampusConnect } from "./seed-data/seed-campusconnect";

const prisma = new PrismaClient();

seedCampusConnect(prisma)
  .then((r) => console.log(r.summary))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
