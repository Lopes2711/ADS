import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getMainSchedule } from '@/lib/scheduleData';

// @next-codemod-ignore
export const instant = false;


const PAGE_SIZE = 100;

export default async function HorariosPage({ searchParams }: { searchParams: Promise<{ pagina?: string; problemas?: string }> }) {
  const { pagina, problemas } = await searchParams;
  const page = Math.max(1, Number(pagina) || 1);
  const onlyProblems = problemas === '1';
  const schedule = await getMainSchedule();
  const where = { scheduleId: schedule?.id ?? '', ...(onlyProblems ? { violations: { some: {} } } : {}) };
  const total = await prisma.lesson.count({ where });
  const lessons = await prisma.lesson.findMany({
    where,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: {
      shift: { include: { course: true } },
      room: true,
      professor: true,
      violations: true,
    },
    orderBy: { startTime: 'asc' },
  });

  const getDayName = (d: Date) => {
    const days = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    return days[d.getDay()];
  };

  const formatTime = (d: Date) => {
    return d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Horários &amp; Aulas</h1>
          <p className="text-slate-500 text-sm mt-1">{schedule?.name ?? 'Sem horário'} — {total} aulas{onlyProblems ? ' com violações' : ''} (página {page} de {Math.max(1, Math.ceil(total / PAGE_SIZE))})</p>
        </div>
        <Link href="/" className="text-sm text-blue-600 hover:underline">&larr; Voltar ao Início</Link>
      </div>

      <div className="flex gap-4 text-sm">
        <Link href={`/horarios?problemas=${onlyProblems ? 0 : 1}`} className="text-blue-600 hover:underline">{onlyProblems ? 'Ver todas as aulas' : 'Ver só aulas com violações'}</Link>
        {page > 1 && <Link href={`/horarios?pagina=${page - 1}${onlyProblems ? '&problemas=1' : ''}`} className="text-blue-600 hover:underline">&larr; Anterior</Link>}
        {page * PAGE_SIZE < total && <Link href={`/horarios?pagina=${page + 1}${onlyProblems ? '&problemas=1' : ''}`} className="text-blue-600 hover:underline">Seguinte &rarr;</Link>}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Dia &amp; Hora</th>
                <th className="px-4 py-3">Unidade Curricular</th>
                <th className="px-4 py-3">Turno / Alunos</th>
                <th className="px-4 py-3">Docente</th>
                <th className="px-4 py-3">Sala</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lessons.map((lesson) => {
                const startTime = new Date(lesson.startTime);
                const endTime = new Date(lesson.endTime);
                const hasViolations = lesson.violations.length > 0;

                return (
                  <tr key={lesson.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{getDayName(startTime)}</div>
                      <div className="text-xs text-slate-500">{formatTime(startTime)} - {formatTime(endTime)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{lesson.shift.course.acronym}</div>
                      <div className="text-xs text-slate-500">{lesson.shift.course.name}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{lesson.shift.name}</div>
                      <div className="text-xs text-slate-500">
                        {lesson.shift.enrolledStudents} alunos {lesson.shift.roomTypeReq && `• ${lesson.shift.roomTypeReq}`}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{lesson.professor?.name ?? <span className="text-slate-400 italic">Não atribuído</span>}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {lesson.room ? (
                        <div>
                          <div className="font-medium text-slate-800">{lesson.room.name}</div>
                          <div className="text-xs text-slate-500">{lesson.room.capacity} lug. ({lesson.room.type})</div>
                        </div>
                      ) : (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                          Sem sala
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {hasViolations ? (
                        <div className="space-y-1">
                          {lesson.violations.map((v) => (
                            <span
                              key={v.id}
                              className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded mr-1 ${
                                v.severity === 'ERRO' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                              }`}
                              title={v.description}
                            >
                              {v.ruleCode || v.severity}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          ✓ Conforme
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
