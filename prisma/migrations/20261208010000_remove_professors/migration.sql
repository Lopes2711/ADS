PRAGMA foreign_keys=OFF;
BEGIN;
CREATE TABLE "new_Lesson" (
 "id" TEXT NOT NULL PRIMARY KEY, "date" DATETIME NOT NULL, "startTime" DATETIME NOT NULL, "endTime" DATETIME NOT NULL,
 "scheduleId" TEXT NOT NULL, "shiftId" TEXT NOT NULL, "roomId" TEXT, "sourceKey" TEXT, "sourceRoom" TEXT, "enrolled" INTEGER, "requirement" TEXT, "groups" TEXT, "degreeSource" TEXT,
 CONSTRAINT "Lesson_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "Lesson_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "Lesson_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Lesson" ("id","date","startTime","endTime","scheduleId","shiftId","roomId","sourceKey","sourceRoom","enrolled","requirement","groups","degreeSource") SELECT "id","date","startTime","endTime","scheduleId","shiftId","roomId","sourceKey","sourceRoom","enrolled","requirement","groups","degreeSource" FROM "Lesson";
DROP TABLE "Lesson";
ALTER TABLE "new_Lesson" RENAME TO "Lesson";
CREATE INDEX "Lesson_scheduleId_startTime_idx" ON "Lesson"("scheduleId","startTime");
DROP TABLE "ProfessorUnavailability";
DROP TABLE "Professor";
DELETE FROM "Violation" WHERE "ruleCode" IN ('PROFESSOR_OVERLAP','OVERLAP_PROFESSOR');
DELETE FROM "Rule" WHERE "code" IN ('PROFESSOR_OVERLAP','OVERLAP_PROFESSOR');
UPDATE "User" SET "role"='STUDENT' WHERE "role"='PROFESSOR';
UPDATE "Schedule" SET "name"='Alteração anterior · ' || "id" WHERE "name" LIKE 'Docente · %';
UPDATE "ScheduleChange" SET "kind"='Alteração anterior', "detail"='{}' WHERE "kind"='Docente';
UPDATE "ScheduleChange" SET "beforeJson"=json_set("beforeJson",'$.findings',json((SELECT json_group_array(json(value)) FROM json_each("beforeJson",'$.findings') WHERE json_extract(value,'$.code') NOT IN ('PROFESSOR_OVERLAP','OVERLAP_PROFESSOR')))) WHERE json_valid("beforeJson");
UPDATE "ScheduleChange" SET "beforeJson"=json_set("beforeJson",'$.metrics',json((SELECT json_group_array(json(value)) FROM json_each("beforeJson",'$.metrics') WHERE json_extract(value,'$.code') NOT IN ('PROFESSOR_OVERLAP','OVERLAP_PROFESSOR')))) WHERE json_valid("beforeJson");
UPDATE "ScheduleChange" SET "afterJson"=json_set("afterJson",'$.findings',json((SELECT json_group_array(json(value)) FROM json_each("afterJson",'$.findings') WHERE json_extract(value,'$.code') NOT IN ('PROFESSOR_OVERLAP','OVERLAP_PROFESSOR')))) WHERE json_valid("afterJson");
UPDATE "ScheduleChange" SET "afterJson"=json_set("afterJson",'$.metrics',json((SELECT json_group_array(json(value)) FROM json_each("afterJson",'$.metrics') WHERE json_extract(value,'$.code') NOT IN ('PROFESSOR_OVERLAP','OVERLAP_PROFESSOR')))) WHERE json_valid("afterJson");
UPDATE "ScheduleChange" SET "policyJson"=(SELECT json_group_array(json(value)) FROM json_each("policyJson") WHERE json_extract(value,'$.code') NOT IN ('PROFESSOR_OVERLAP','OVERLAP_PROFESSOR')) WHERE json_valid("policyJson");
COMMIT;
PRAGMA foreign_keys=ON;
