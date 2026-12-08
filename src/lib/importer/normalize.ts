import { parseCsv, toRecords } from '../csv';

/**
 * Transformação dos CSVs (HorarioDeExemplo + ClassroomsCatalog) para o modelo de
 * dados relacional (Requisito 2). Função pura: não toca na base de dados.
 */
export interface RoomInput { name: string; building: string | null; capacity: number; capacityExam: number; type: string; features: string[]; fromCatalog: boolean }
export interface CourseInput { acronym: string; name: string; degree: string }
export interface ShiftInput { key: string; name: string; type: string | null; classGroup: string | null; enrolledStudents: number; roomTypeReq: string | null; needsRoom: boolean; courseAcronym: string }
export interface LessonInput { shiftKey: string; roomName: string | null; start: Date; end: Date }

export interface NormalizedDataset {
  rooms: RoomInput[];
  featureNames: string[];
  courses: CourseInput[];
  shifts: ShiftInput[];
  lessons: LessonInput[];
  stats: {
    rowsRead: number; lessonsKept: number; skippedNoDate: number; skippedDuplicates: number;
    roomsFromCatalog: number; roomsOnlyInSchedule: string[]; shiftsWithVaryingRequest: number;
  };
}

const NO_ROOM = 'Não necessita de sala';
const FIXED_COLUMNS = 5; // Edifício;Nome sala;Capacidade Normal;Capacidade Exame;Nº características

function deriveRoomType(features: string[]): string {
  const has = (re: RegExp) => features.some((f) => re.test(f));
  if (has(/^Laborat|^Lab /i)) return 'Laboratório';
  if (has(/Anfiteatro/i)) return 'Anfiteatro';
  if (has(/Mestrado/i)) return 'Sala de Mestrado';
  if (has(/Arq/i)) return 'Arquitetura';
  if (has(/BYOD/i)) return 'BYOD';
  if (has(/Sala de Aulas normal|Sala\/anfiteatro/i)) return 'Normal';
  return features[0] ?? 'Outra';
}

function parseDateTime(day: string, time: string): Date | null {
  const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(day);
  const t = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!d || !t) return null;
  return new Date(Number(d[3]), Number(d[2]) - 1, Number(d[1]), Number(t[1]), Number(t[2]));
}

function shiftType(turno: string): string | null {
  return /([A-Za-z]+)\d+$/.exec(turno)?.[1] ?? null;
}

export function normalizeDataset(horarioCsv: string, salasCsv: string): NormalizedDataset {
  // ---- Salas (catálogo) ----
  const catalogRows = parseCsv(salasCsv);
  const catalogHeader = catalogRows[0].map((h) => h.trim());
  const featureColumns = catalogHeader.slice(FIXED_COLUMNS);
  const rooms = new Map<string, RoomInput>();
  const featureSet = new Set<string>();

  for (const r of catalogRows.slice(1)) {
    const name = r[1]?.trim();
    if (!name) continue;
    const features = featureColumns.filter((_, i) => (r[FIXED_COLUMNS + i] ?? '').trim().toUpperCase() === 'X');
    features.forEach((f) => featureSet.add(f));
    rooms.set(name, {
      name,
      building: r[0]?.trim() || null,
      capacity: Number(r[2]) || 0,
      capacityExam: Number(r[3]) || 0,
      type: deriveRoomType(features),
      features,
      fromCatalog: true,
    });
  }

  // ---- Horário ----
  const rows = toRecords(parseCsv(horarioCsv));
  const courses = new Map<string, CourseInput>(); // por nome de UC
  const usedAcronyms = new Set<string>();
  const shifts = new Map<string, ShiftInput>();
  const requests = new Map<string, Map<string, number>>(); // turno -> característica -> nº
  const lessons: LessonInput[] = [];
  const seen = new Set<string>();
  const roomsOnlyInSchedule = new Set<string>();
  let skippedNoDate = 0;
  let skippedDuplicates = 0;

  const acronymFor = (ucName: string, turno: string): string => {
    const code = /^(\d{3,})/.exec(turno)?.[1];
    let base = code ?? ucName.split(/\s+/).filter((w) => w.length > 2).map((w) => w[0]).join('').toUpperCase().slice(0, 6);
    if (!base) base = 'UC';
    let acr = base;
    for (let n = 2; usedAcronyms.has(acr); n++) acr = `${base}-${n}`;
    usedAcronyms.add(acr);
    return acr;
  };

  for (const r of rows) {
    const start = parseDateTime(r['Dia'], r['Início']);
    const end = parseDateTime(r['Dia'], r['Fim']);
    if (!start || !end) { skippedNoDate++; continue; }

    const dupKey = Object.values(r).join('|');
    if (seen.has(dupKey)) { skippedDuplicates++; continue; }
    seen.add(dupKey);

    const ucName = r['Unidade de execução'];
    const turno = r['Turno'];
    let course = courses.get(ucName);
    if (!course) {
      course = { acronym: acronymFor(ucName, turno), name: ucName, degree: r['Curso'] };
      courses.set(ucName, course);
    }

    const requested = r['Características da sala pedida para a aula'];
    const needsRoom = requested !== NO_ROOM;
    let shift = shifts.get(turno);
    if (!shift) {
      shift = {
        key: turno, name: turno, type: shiftType(turno), classGroup: r['Turma'] || null,
        enrolledStudents: Number(r['Inscritos no turno']) || 0, roomTypeReq: null, needsRoom, courseAcronym: course.acronym,
      };
      shifts.set(turno, shift);
    }
    if (needsRoom && requested) {
      const m = requests.get(turno) ?? new Map<string, number>();
      m.set(requested, (m.get(requested) ?? 0) + 1);
      requests.set(turno, m);
    }

    const roomName = r['Sala da aula'] || null;
    if (roomName) {
      const real = (r['Características reais da sala'] || '').split(',').map((s) => s.trim()).filter(Boolean);
      real.forEach((f) => featureSet.add(f));
      let room = rooms.get(roomName);
      if (!room) {
        room = { name: roomName, building: null, capacity: Number(r['Lotação']) || 0, capacityExam: 0, type: 'Outra', features: [], fromCatalog: false };
        rooms.set(roomName, room);
        roomsOnlyInSchedule.add(roomName);
      }
      for (const f of real) if (!room.features.includes(f)) room.features.push(f);
      room.type = deriveRoomType(room.features);
    }

    lessons.push({ shiftKey: turno, roomName, start, end });
  }

  // Característica pedida por turno = a mais frequente
  let shiftsWithVaryingRequest = 0;
  for (const [turno, m] of requests) {
    const sorted = [...m.entries()].sort((a, b) => b[1] - a[1]);
    shifts.get(turno)!.roomTypeReq = sorted[0][0];
    if (sorted.length > 1) shiftsWithVaryingRequest++;
  }

  return {
    rooms: [...rooms.values()],
    featureNames: [...featureSet].sort(),
    courses: [...courses.values()],
    shifts: [...shifts.values()],
    lessons,
    stats: {
      rowsRead: rows.length, lessonsKept: lessons.length, skippedNoDate, skippedDuplicates,
      roomsFromCatalog: [...rooms.values()].filter((x) => x.fromCatalog).length,
      roomsOnlyInSchedule: [...roomsOnlyInSchedule], shiftsWithVaryingRequest,
    },
  };
}

/** Constrói os registos em memória que o motor de regras consome (sem BD). */
import type { LessonRecord, RoomRecord } from '../timetable/types';
export function toLessonRecords(ds: NormalizedDataset): LessonRecord[] {
  const roomByName = new Map(ds.rooms.map((r) => [r.name, r]));
  const shiftByKey = new Map(ds.shifts.map((s) => [s.key, s]));
  const courseByAcr = new Map(ds.courses.map((c) => [c.acronym, c]));
  return ds.lessons.map((l, i) => {
    const s = shiftByKey.get(l.shiftKey)!;
    const room = l.roomName ? roomByName.get(l.roomName)! : null;
    const d = l.start;
    return {
      id: `L${i}`, courseId: s.courseAcronym, courseAcronym: courseByAcr.get(s.courseAcronym)!.acronym,
      shiftId: s.key, shiftName: s.name, classGroup: s.classGroup, shiftType: s.type, enrolled: s.enrolledStudents,
      requestedFeature: s.roomTypeReq, needsRoom: s.needsRoom,
      roomId: room?.name ?? null, roomName: room?.name ?? null, roomCapacity: room?.capacity ?? null,
      roomType: room?.type ?? null, roomFeatures: room?.features ?? [],
      professorId: null, professorName: null,
      start: l.start.getTime(), end: l.end.getTime(),
      dayKey: d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(),
    };
  });
}

export function toRoomRecords(ds: NormalizedDataset): RoomRecord[] {
  return ds.rooms.map((r) => ({ id: r.name, name: r.name, building: r.building, capacity: r.capacity, capacityExam: r.capacityExam, type: r.type, features: r.features }));
}
