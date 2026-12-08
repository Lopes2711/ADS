import { prisma } from './prisma';
import type { RoomRecord } from './timetable/types';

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
