import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { prisma } from '../src/infrastructure/persistence/prisma/client.ts';
import { change } from '../src/infrastructure/persistence/prisma/schedule-commands.ts';
import { view } from '../src/infrastructure/persistence/prisma/workspace-query.ts';
import {
  parseAcademicCalendar,
  calendarIssue,
  academicIssue
} from '../src/domain/scheduling/engine.ts';

let temporaryScheduleId;

try {
  const schedule = await prisma.schedule.findFirst({
    where: { lessons: { some: {} } },
    orderBy: { createdAt: 'asc' }
  });
  assert.ok(schedule, 'Não existe um horário importado para o benchmark.');

  const calendar = parseAcademicCalendar(schedule.calendarJson);
  assert.ok(calendar, 'O horário de referência não tem calendário académico.');

  const pageStart = performance.now();
  const page = await view('mudancas', { schedule: schedule.id });
  const pageElapsedMs = Math.round(performance.now() - pageStart);

  assert.equal(page.sid, schedule.id);
  assert.ok(page.lessons.length <= 10, 'A página deve carregar no máximo 10 aulas.');

  // Select a lesson from the busiest teaching day, not the first sparse date.
  const starts = await prisma.lesson.findMany({
    where: { scheduleId: schedule.id },
    select: { startTime: true }
  });
  const countsByDay = new Map();
  for (const lesson of starts) {
    const day = lesson.startTime.toISOString().slice(0, 10);
    countsByDay.set(day, (countsByDay.get(day) ?? 0) + 1);
  }
  const busiestDays = [...countsByDay.entries()].sort((a, b) => b[1] - a[1]);

  let selected;
  let selectedDay;
  let selectedDayCount = 0;
  for (const [day, count] of busiestDays) {
    const dayStart = new Date(day + 'T00:00:00.000Z');
    const candidates = await prisma.lesson.findMany({
      where: {
        scheduleId: schedule.id,
        startTime: { gte: dayStart, lt: new Date(+dayStart + 86400000) },
        enrolled: { not: null },
        firstSemester: { in: [0, 1] }
      },
      include: {
        shift: { include: { course: true } },
        room: { include: { features: true } }
      },
      orderBy: { startTime: 'asc' }
    });
    selected = candidates.find(lesson =>
      !calendarIssue(lesson.startTime, lesson.endTime) &&
      !academicIssue(lesson, calendar)
    );
    if (selected) {
      selectedDay = day;
      selectedDayCount = count;
      break;
    }
  }
  assert.ok(selected, 'Não foi encontrada uma aula elegível num dia com aulas.');

  const currentEnrolled = selected.enrolled ?? selected.shift.enrolledStudents;
  const nextEnrolled = currentEnrolled >= 9999 ? currentEnrolled - 1 : currentEnrolled + 1;

  const simulationStart = performance.now();
  temporaryScheduleId = await change(
    schedule.id,
    selected.id,
    'Inscritos',
    String(nextEnrolled),
    ''
  );
  const simulationElapsedMs = Math.round(performance.now() - simulationStart);

  const saved = await prisma.scheduleChange.findFirstOrThrow({
    where: { scheduleId: temporaryScheduleId },
    select: { detail: true, beforeJson: true, afterJson: true }
  });

  const detail = JSON.parse(saved.detail);
  const before = JSON.parse(saved.beforeJson);
  const after = JSON.parse(saved.afterJson);
  const fullCount = await prisma.lesson.count({ where: { scheduleId: schedule.id } });

  assert.equal(detail.analysisScope, 'datas-afetadas');
  assert.ok(before.total > 0 && before.total < fullCount,
    'A análise anterior deve estar limitada às aulas das datas afetadas.');
  assert.ok(after.total > 0 && after.total < fullCount,
    'A análise posterior deve estar limitada às aulas das datas afetadas.');

  console.log(JSON.stringify({
    scheduleLessons: fullCount,
    pageRows: page.lessons.length,
    pageDataMs: pageElapsedMs,
    busiestDay: selectedDay,
    busiestDayOccurrences: selectedDayCount,
    affectedDateRowsBefore: before.total,
    affectedDateRowsAfter: after.total,
    simulationAndPersistenceMs: simulationElapsedMs,
    analysisScope: detail.analysisScope,
    affectedDays: detail.affectedDays
  }, null, 2));
} finally {
  if (temporaryScheduleId) {
    await prisma.schedule.delete({ where: { id: temporaryScheduleId } });
  }
  await prisma.$disconnect();
}
