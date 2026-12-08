import { prisma } from './prisma';
import type { RoomRecord } from './timetable/types';
import type { SplitRecommendationLesson } from './timetable/splitRecommendations';

/** Horário ativo (o principal; se não houver, o primeiro). */
export async function getMainSchedule() {
  return (await prisma.schedule.findFirst({ where: { isMain: true } })) ?? (await prisma.schedule.findFirst());
}

export async function loadRoomRecords(): Promise<RoomRecord[]> {
  const rooms = await prisma.room.findMany({ include: { features: { select: { name: true } } } });
  return rooms.map((r) => ({
    id: r.id, name: r.name, building: r.building, capacity: r.capacity, capacityExam: r.capacityExam, type: r.type,
    features: r.features.map((f) => f.name),
  }));
}


/** Carrega apenas os campos necessários para detetar propostas de desdobramento. */
export async function loadSplitRecommendationLessons(scheduleId: string): Promise<SplitRecommendationLesson[]> {
  const lessons = await prisma.lesson.findMany({
    where: { scheduleId },
    select: {
      id: true,
      startTime: true,
      endTime: true,
      shiftId: true,
      roomId: true,
      shift: {
        select: {
          name: true,
          parentShiftId: true,
          enrolledStudents: true,
          roomTypeReq: true,
          needsRoom: true,
          course: { select: { acronym: true } },
        },
      },
    },
  });

  return lessons.map((lesson) => {
    const start = lesson.startTime.getTime();
    const end = lesson.endTime.getTime();
    const date = lesson.startTime;
    return {
      id: lesson.id,
      shiftId: lesson.shiftId,
      shiftName: lesson.shift.name,
      courseAcronym: lesson.shift.course.acronym,
      parentShiftId: lesson.shift.parentShiftId,
      enrolled: lesson.shift.enrolledStudents,
      requestedFeature: lesson.shift.roomTypeReq,
      needsRoom: lesson.shift.needsRoom,
      roomId: lesson.roomId,
      start,
      end,
      dayKey: date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate(),
    };
  });
}
