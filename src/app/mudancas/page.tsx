import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { ScenarioSimulator } from '@/components/ScenarioSimulator';

// @next-codemod-ignore
export const instant = false;

export default async function MudancasPage() {
  const [shifts, professors, schedules, violationCounts] = await Promise.all([
    prisma.shift.findMany({
      where: { parentShiftId: null },
      select: { id: true, name: true, enrolledStudents: true, course: { select: { acronym: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.professor.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.schedule.findMany({ orderBy: { createdAt: 'asc' }, include: { _count: { select: { lessons: true } } } }),
    prisma.violation.groupBy({ by: ['scheduleId'], _count: true }),
  ]);
  const violationsOf = (id: string) => violationCounts.find((v) => v.scheduleId === id)?._count ?? 0;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mudanças Ad-hoc &amp; Impacto</h1>
          <p className="text-slate-500 text-sm mt-1">Requisito 8 — Desdobramento de turnos, troca de docentes e impacto de cada mudança na qualidade do horário</p>
        </div>
        <Link href="/" className="text-sm text-blue-600 hover:underline">&larr; Voltar ao Início</Link>
      </div>

      <ScenarioSimulator
        shifts={shifts.map((s) => ({ id: s.id, name: s.name, acronym: s.course.acronym, enrolled: s.enrolledStudents }))}
        professors={professors}
      />

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Horários e cenários ({schedules.length})</h2>
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
              <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">Tipo</th><th className="px-4 py-3">Aulas</th><th className="px-4 py-3">Violações</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">{s.name}</td>
                  <td className="px-4 py-3">{s.isMain ? <span className="text-xs font-semibold text-emerald-700">Principal</span> : <span className="text-xs text-slate-500">Cenário</span>}</td>
                  <td className="px-4 py-3">{s._count.lessons}</td>
                  <td className="px-4 py-3">{violationsOf(s.id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
