import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getMainSchedule } from '@/lib/scheduleData';
import { RoomSuggester } from '@/components/RoomSuggester';
import { getRuleLabel } from '@/lib/timetable/uiLabels';

// @next-codemod-ignore
export const instant = false;

const ROOM_RULES = ['ROOM_CAPACITY', 'ROOM_TYPE', 'MISSING_ROOM', 'ROOM_OVERLAP'];

export default async function AlocacaoPage() {
  const schedule = await getMainSchedule();
  if (!schedule) {
    return (
      <section className="rounded-xl border border-blue-200 bg-blue-50 p-6">
        <p className="text-sm font-medium text-blue-700">Organização das salas</p>
        <h1 className="mt-1 text-xl font-bold text-slate-950">Importe um horário para começar</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Depois de carregar o horário e o catálogo, poderá analisar as salas e obter sugestões para cada aula.</p>
        <Link href="/importar" className="mt-4 inline-flex rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Importar horário</Link>
      </section>
    );
  }
  const scheduleId = schedule.id;

  const [rooms, totalLessons, withoutRoom, byRule, problems] = await Promise.all([
    prisma.room.count(),
    prisma.lesson.count({ where: { scheduleId } }),
    prisma.lesson.count({ where: { scheduleId, roomId: null, shift: { needsRoom: true } } }),
    prisma.violation.groupBy({ by: ['ruleCode'], where: { scheduleId, ruleCode: { in: ROOM_RULES } }, _count: true }),
    prisma.violation.findMany({
      where: { scheduleId, ruleCode: { in: ROOM_RULES } },
      take: 80,
      orderBy: { ruleCode: 'asc' },
      include: { lesson: { include: { shift: { include: { course: true } }, room: true } } },
    }),
  ]);
  const count = (code: string) => byRule.find((item) => item.ruleCode === code)?._count ?? 0;

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-blue-700">Organização das salas</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">Alocação de salas</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Consulte os problemas identificados e obtenha sugestões de salas adequadas à dimensão das turmas, às características necessárias e à disponibilidade.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6" aria-label="Resumo das salas">
        <SummaryCard label="Salas registadas" value={rooms} />
        <SummaryCard label="Aulas no horário" value={totalLessons} />
        <SummaryCard label="Aulas sem sala" value={withoutRoom} tone="text-amber-700" />
        <SummaryCard label="Aulas com lugares insuficientes" value={count('ROOM_CAPACITY')} tone="text-rose-700" />
        <SummaryCard label="Aulas com sala inadequada" value={count('ROOM_TYPE')} tone="text-amber-700" />
        <SummaryCard label="Conflitos de sala" value={count('ROOM_OVERLAP')} tone="text-rose-700" />
      </section>

      <RoomSuggester />

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">Aulas que precisam de atenção</h2>
          <p className="mt-1 text-sm text-slate-600">Situações relacionadas com a sala atualmente atribuída.</p>
        </div>
        {problems.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800">
            Não foram encontrados problemas nas salas atribuídas.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Unidade curricular / turno</th>
                    <th className="px-4 py-3">Inscritos</th>
                    <th className="px-4 py-3">Tipo de sala necessário</th>
                    <th className="px-4 py-3">Sala atual</th>
                    <th className="px-4 py-3">Situação</th>
                    <th className="px-4 py-3">Próximo passo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {problems.map((violation) => (
                    <tr key={violation.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-800">{violation.lesson.shift.course.acronym} — {violation.lesson.shift.name}</td>
                      <td className="px-4 py-3 tabular-nums">{violation.lesson.shift.enrolledStudents}</td>
                      <td className="px-4 py-3 text-slate-600">{violation.lesson.shift.roomTypeReq ?? 'Sem preferência'}</td>
                      <td className="px-4 py-3 text-slate-600">{violation.lesson.room ? `${violation.lesson.room.name} (${violation.lesson.room.capacity} lugares)` : 'Por atribuir'}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{getRuleLabel(violation.ruleCode)}</p>
                        <p className="mt-1 text-xs leading-5 text-slate-500">{violation.description}</p>
                      </td>
                      <td className="px-4 py-3">
                        {['ROOM_CAPACITY', 'ROOM_TYPE', 'MISSING_ROOM'].includes(violation.ruleCode ?? '') ? (
                          <Link href={`/mudancas?turno=${encodeURIComponent(violation.lesson.shiftId)}`} className="whitespace-nowrap text-xs font-semibold text-blue-700 hover:underline">Ver opções para este turno →</Link>
                        ) : <span className="text-xs text-slate-400">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {count('ROOM_CAPACITY') + count('ROOM_TYPE') + count('ROOM_OVERLAP') + count('MISSING_ROOM') > problems.length && (
              <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">A lista apresenta as primeiras {problems.length} situações.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({ label, value, tone = 'text-slate-950' }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs leading-5 text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{value.toLocaleString('pt-PT')}</p>
    </div>
  );
}
