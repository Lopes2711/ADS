ALTER TABLE "Schedule" ADD COLUMN "parentId" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "sourceKey" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "sourceRoom" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "enrolled" INTEGER;
ALTER TABLE "Lesson" ADD COLUMN "requirement" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "groups" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "degreeSource" TEXT;
CREATE INDEX "Lesson_scheduleId_startTime_idx" ON "Lesson"("scheduleId","startTime");
CREATE TABLE "ScheduleChange" ("id" TEXT NOT NULL PRIMARY KEY,"scheduleId" TEXT NOT NULL,"kind" TEXT NOT NULL,"detail" TEXT NOT NULL,"beforeJson" TEXT NOT NULL,"afterJson" TEXT NOT NULL,"policyJson" TEXT NOT NULL,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY("scheduleId") REFERENCES "Schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE);
