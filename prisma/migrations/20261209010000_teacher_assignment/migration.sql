ALTER TABLE "Lesson" ADD COLUMN "teacherName" TEXT;

INSERT OR IGNORE INTO "Rule" ("id", "code", "name", "description", "isActive", "severity", "parameters")
VALUES (lower(hex(randomblob(16))), 'TEACHER_OVERLAP', 'Conflito de docentes', 'Um docente não pode estar atribuído a duas aulas simultâneas.', 1, 'ERRO', NULL);
