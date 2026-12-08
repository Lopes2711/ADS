-- AlterTable
ALTER TABLE "Room" ADD COLUMN "capacityExam" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Shift" ADD COLUMN "needsRoom" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Shift" ADD COLUMN "classGroup" TEXT;

-- AlterTable
ALTER TABLE "Rule" ADD COLUMN "weight" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "Lesson_scheduleId_idx" ON "Lesson"("scheduleId");

-- CreateIndex
CREATE INDEX "Lesson_scheduleId_date_idx" ON "Lesson"("scheduleId", "date");

-- CreateIndex
CREATE INDEX "Violation_scheduleId_ruleCode_idx" ON "Violation"("scheduleId", "ruleCode");
