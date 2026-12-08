import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getMainSchedule } from '@/lib/scheduleData';
import { RoomSuggester } from '@/components/RoomSuggester';

// @next-codemod-ignore
export const instant = false;

const ROOM_RULES = ['ROOM_CAPACITY', 'ROOM_TYPE', 'MISSING_ROOM', 'ROOM_OVERLAP'];

export default async function AlocacaoPage() {
  const schedule = await getMainSchedule();
  const scheduleId = schedule?.id ?? '';

  const [rooms, totalLessons, withoutRoom, byRule, problems] = await Promise.all([
    prisma.room.count(),
    prisma.lesson.count({ where: { scheduleId } }),
    prisma.lesson.count({ where: { scheduleId, roomId: null, shift: { needsRoom: true } } }),
    prisma.violation.groupBy({ by: ['ruleCode'], where: { scheduleId, ruleCode: { in: ROOM_RULES } }, _count: true }),
    prisma.violation.findMany({
      where: { scheduleId, ruleCode: { in: ['ROOM_CAPACITY', 'ROOM_TYPE', 'ROOM_OVERLAP'] } },
      take: 100,
      orderBy: { ruleCode: 'asc' },
      include: { lesson: { include: { shift: { include: { course: true } }, room: true } } },
    }),
  ]);
  const count = (code: string) => byRule.find((r) => r.ruleCode === code)?._count ?? 0;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Alocação de Salas</h1>
          <p className="text-slate-500 text-sm mt-1">Requisito 4 — Sugestão de salas segundo inscritos, características pedidas e disponibilidade</p>
        </div>
        <Link href="/" className="text-sm text-blue-600 hover:underline">&larr; Voltar ao Início</Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
        {[
          ['Salas', rooms, ''],
          ['Aulas', totalLessons, ''],
          ['Sem sala', withoutRoom, 'text-amber-700'],
          ['Sobrelotadas', count('ROOM_CAPACITY'), 'text-rose-600'],
          ['Característica em falta', count('ROOM_TYPE'), 'text-amber-700'],
        ].map(([label, value, tone]) => (
          <div key={String(label)} className="p-3 bg-white rounded border border-slate-200">
            <div className={`text-2xl font-bold text-slate-900 ${tone}`}>{value}</div>
            <div className="text-xs text-slate-500 mt-1 uppercase font-medium">{label}</div>
          </div>
        ))}
      </div>

      <RoomSuggester />

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Problemas de sala detetados (primeiros {problems.length})</h2>
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Aula / Turno</th>
                <th className="px-4 py-3">Inscritos</th>
                <th className="px-4 py-3">Pedido</th>
                <th className="px-4 py-3">Sala</th>
                <th className="px-4 py-3">Problema</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {problems.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-800">{v.lesson.shift.course.acronym} — {v.lesson.shift.name}</td>
                  <td className="px-4 py-3">{v.lesson.shift.enrolledStudents}</td>
                  <td className="px-4 py-3 text-slate-600">{v.lesson.shift.roomTypeReq ?? 'Qualquer'}</td>
                  <td className="px-4 py-3">{v.lesson.room ? `${v.lesson.room.name} (${v.lesson.room.capacity} lugares)` : '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{v.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
