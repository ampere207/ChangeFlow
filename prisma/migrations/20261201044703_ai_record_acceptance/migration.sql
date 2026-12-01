-- AlterTable
ALTER TABLE "AIRecord" ADD COLUMN     "accepted" JSONB,
ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "subjectId" TEXT;

-- CreateIndex
CREATE INDEX "AIRecord_projectId_kind_subjectId_idx" ON "AIRecord"("projectId", "kind", "subjectId");
