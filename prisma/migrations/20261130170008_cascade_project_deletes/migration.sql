-- DropForeignKey
ALTER TABLE "BaselineItem" DROP CONSTRAINT "BaselineItem_versionId_fkey";

-- DropForeignKey
ALTER TABLE "EcoTask" DROP CONSTRAINT "EcoTask_sciId_fkey";

-- DropForeignKey
ALTER TABLE "Review" DROP CONSTRAINT "Review_sciId_fkey";

-- DropForeignKey
ALTER TABLE "Review" DROP CONSTRAINT "Review_versionId_fkey";

-- AddForeignKey
ALTER TABLE "BaselineItem" ADD CONSTRAINT "BaselineItem_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "SciVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcoTask" ADD CONSTRAINT "EcoTask_sciId_fkey" FOREIGN KEY ("sciId") REFERENCES "Sci"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_sciId_fkey" FOREIGN KEY ("sciId") REFERENCES "Sci"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "SciVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
