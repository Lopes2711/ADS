// Verifica importação + motor de regras sobre os CSV reais, sem base de dados.
// Uso: npm run verify:data [-- <horario.csv> <salas.csv>]   (por omissão usa data/)
import { readFileSync } from 'node:fs';
import { HORARIO_FILE, SALAS_FILE, dataPath } from '../src/lib/importer/paths';
import { normalizeDataset, toLessonRecords, toRoomRecords } from '../src/lib/importer/normalize';
import { defaultRuleConfigs, evaluateLessons } from '../src/lib/timetable/engine';
import { applySuggestions, suggestRooms } from '../src/lib/timetable/roomAllocation';
import { simulateChanges } from '../src/lib/timetable/scenario';

const [horario = dataPath(HORARIO_FILE), salas = dataPath(SALAS_FILE)] = process.argv.slice(2);
let t = performance.now();
const ds = normalizeDataset(readFileSync(horario, 'utf8'), readFileSync(salas, 'utf8'));
console.log(`Normalização: ${(performance.now() - t).toFixed(0)} ms`);
console.log({ courses: ds.courses.length, shifts: ds.shifts.length, rooms: ds.rooms.length, features: ds.featureNames.length, lessons: ds.lessons.length });
console.log(ds.stats);

t = performance.now();
const rep = evaluateLessons(toLessonRecords(ds), defaultRuleConfigs());
console.log(`Avaliação de regras: ${(performance.now() - t).toFixed(0)} ms`);
console.log({ totalLessons: rep.totalLessons, violations: rep.violations.length, erros: rep.errorsCount, avisos: rep.warningsCount, hardPenalty: rep.hardPenalty, softPenalty: rep.softPenalty, penalty: rep.penalty });
console.table(rep.byRule);
for (const code of Object.keys(rep.byRule)) {
  const v = rep.violations.find((x) => x.ruleCode === code);
  if (v) console.log(`[${code}] ${v.description}`);
}

// ---- Requisito 4: sugestão de salas ----
const records = toLessonRecords(ds);
const rooms = toRoomRecords(ds);
const cfgs = defaultRuleConfigs();
const roomCodes = ['ROOM_CAPACITY', 'ROOM_TYPE', 'MISSING_ROOM', 'ROOM_OVERLAP'];
const show = (r: typeof rep) => ({ ...Object.fromEntries(roomCodes.map((c) => [c, r.byRule[c]?.count ?? 0])), penalidadeHard: r.hardPenalty, penalidadeSoftBruta: r.softPenalty, penalidadeTotal: r.penalty });

t = performance.now();
const sugAll = suggestRooms(records, rooms, { mode: 'all' });
console.log(`\nSugestão de salas (re-planear tudo, ${sugAll.length} aulas): ${(performance.now() - t).toFixed(0)} ms, sem sala: ${sugAll.filter((x) => x.status === 'SEM_SALA').length}`);
console.log('Antes :', show(rep));
console.log('Depois:', show(evaluateLessons(applySuggestions(records, sugAll, rooms), cfgs)));

const sugMissing = suggestRooms(records, rooms, { mode: 'unassigned' });
console.log(`Só aulas sem sala: ${sugMissing.length} aulas, alocadas ${sugMissing.filter((x) => x.status === 'OK').length}`);
console.log('Depois (só sem sala):', show(evaluateLessons(applySuggestions(records, sugMissing, rooms), cfgs)));

// ---- Requisito 8: impacto de um desdobramento num turno sobrelotado real ----
const cap = rep.violations.find((v) => v.ruleCode === 'ROOM_CAPACITY')!;
const shiftId = records.find((r) => r.id === cap.lessonId)!.shiftId;
t = performance.now();
const sim = simulateChanges(records, [{ kind: 'splitShift', shiftId, autoRooms: true }], cfgs, rooms);
console.log(`\nSimulação de desdobramento (${((performance.now() - t)).toFixed(0)} ms):`, sim.impacts[0].summary);
console.log({ before: sim.impacts[0].before, after: sim.impacts[0].after });
console.table(sim.impacts[0].deltaByRule);
