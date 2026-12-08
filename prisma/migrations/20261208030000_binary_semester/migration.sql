-- Preserve the saved classification of derived versions, convert 2 to 0.
ALTER TABLE "Lesson" RENAME COLUMN "semester" TO "firstSemester";
UPDATE "Lesson" SET "firstSemester" = 0 WHERE "firstSemester" = 2;

-- Reclassify imported root schedules by the original CSV day (inclusive cutoff).
-- Prisma SQLite dates may be stored as Unix milliseconds or ISO text.
UPDATE "Lesson"
SET "firstSemester" = CASE
  WHEN (CASE WHEN typeof("date") IN ('integer','real')
             THEN date("date" / 1000, 'unixepoch')
             ELSE substr("date", 1, 10) END)
       <= (SELECT json_extract(s."calendarJson", '$.end1')
           FROM "Schedule" s WHERE s."id" = "Lesson"."scheduleId") THEN 1 ELSE 0 END
WHERE "scheduleId" IN (
  SELECT "id" FROM "Schedule"
  WHERE "parentId" IS NULL AND json_valid("calendarJson")
    AND length(json_extract("calendarJson", '$.end1')) = 10
);
