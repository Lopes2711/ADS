import { randomUUID } from 'node:crypto';
import { prisma } from '../prisma';
import { ensureDefaultRules, evaluateScheduleRules } from '../ruleEngine';
import { normalizeDataset, type NormalizedDataset } from './normalize';

const CHUNK = 1000;

async function createManyChunked<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += CHUNK) await insert(rows.slice(i, i + CHUNK));
}

export interface ImportSummary {
  stats: NormalizedDataset['stats'];
  counts: { courses: number; shifts: number; rooms: number; features: number; lessons: number };
  violations: number;
  errors: number;
  warnings: number;
  penalty: number;
}

/**
 * Transforma os CSV (horário + catálogo de salas) no modelo relacional e avalia as regras.
 * Substitui cursos, turnos, salas, aulas e horários existentes; mantém regras e utilizadores.
 */
export async function importFromCsv(horarioCsv: string, salasCsv: string, scheduleName = 'Horário importado (CSV)'): Promise<ImportSummary> {
  const ds = normalizeDataset(horarioCsv, salasCsv);

  await prisma.violation.deleteMany({});
  await prisma.lesson.deleteMany({});
  await prisma.shift.deleteMany({});
  await prisma.course.deleteMany({});
  await prisma.schedule.deleteMany({});
  await prisma.room.deleteMany({});
  await prisma.roomFeature.deleteMany({});

  await prisma.roomFeature.createMany({ data: ds.featureNames.map((name) => ({ id: randomUUID(), name })) });

  const roomIds = new Map<string, string>();
  await prisma.$transaction(
    ds.rooms.map((r) => {
      const id = randomUUID();
      roomIds.set(r.name, id);
      return prisma.room.create({
        data: {
          id, name: r.name, building: r.building, capacity: r.capacity, capacityExam: r.capacityExam, type: r.type,
          features: { connect: r.features.map((name) => ({ name })) },
        },
      });
    }),
  );

  const courseIds = new Map<string, string>();
  const courseRows = ds.courses.map((c) => {
    const id = randomUUID();
    courseIds.set(c.acronym, id);
    return { id, name: c.name, acronym: c.acronym, degree: c.degree };
  });
  await createManyChunked(courseRows, (data) => prisma.course.createMany({ data }));

  const shiftIds = new Map<string, string>();
  const shiftRows = ds.shifts.map((s) => {
    const id = randomUUID();
    shiftIds.set(s.key, id);
    return {
      id, name: s.name, type: s.type, classGroup: s.classGroup, enrolledStudents: s.enrolledStudents,
      roomTypeReq: s.roomTypeReq, needsRoom: s.needsRoom, courseId: courseIds.get(s.courseAcronym)!,
    };
  });
  await createManyChunked(shiftRows, (data) => prisma.shift.createMany({ data }));

  const schedule = await prisma.schedule.create({ data: { name: scheduleName, isMain: true } });

  const lessonRows = ds.lessons.map((l) => ({
    date: new Date(l.start.getFullYear(), l.start.getMonth(), l.start.getDate()),
    startTime: l.start,
    endTime: l.end,
    scheduleId: schedule.id,
    shiftId: shiftIds.get(l.shiftKey)!,
    roomId: l.roomName ? roomIds.get(l.roomName)! : null,
  }));
  await createManyChunked(lessonRows, (data) => prisma.lesson.createMany({ data }));

  await ensureDefaultRules();
  const result = await evaluateScheduleRules(schedule.id);

  return {
    stats: ds.stats,
    counts: { courses: ds.courses.length, shifts: ds.shifts.length, rooms: ds.rooms.length, features: ds.featureNames.length, lessons: ds.lessons.length },
    violations: result.totalViolations,
    errors: result.errorsCount,
    warnings: result.warningsCount,
    penalty: result.penalty,
  };
}
