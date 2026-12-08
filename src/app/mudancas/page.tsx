import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { ScenarioSimulator } from '@/components/ScenarioSimulator';
import { getMainSchedule, loadRoomRecords, loadSplitRecommendationLessons } from '@/lib/scheduleData';
import { findSplitRecommendations } from '@/lib/timetable/splitRecommendations';

// @next-codemod-ignore
export const instant = false;

type SearchParams = { turno?: string; acao?: string };

export default async function MudancasPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const schedule = await getMainSchedule();
  const [shifts, professors, schedules, violationCounts, lessons, rooms] = await Promise.all([
    prisma.shift.findMany({
      where: { parentShiftId: null },
      select: { id: true, name: true, enrolledStudents: true, course: { select: { acronym: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.professor.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.schedule.findMany({ orderBy: [{ isMain: 'desc' }, { createdAt: 'desc' }], include: { _count: { select: { lessons: true } } } }),
    prisma.violation.groupBy({ by: ['scheduleId'], _count: true }),
    schedule ? loadSplitRecommendationLessons(schedule.id) : Promise.resolve([]),
    schedule ? loadRoomRecords() : Promise.resolve([]),
  ]);
  const violationsOf = (id: string) => violationCounts.find((v) => v.scheduleId === id)?._count ?? 0;
  const splitRecommendations = schedule ? findSplitRecommendations(lessons, rooms) : [];
  const initialKind = params.acao === 'docente' ? 'changeProfessor' : 'splitShift';
  const initialRecommendation = params.acao === 'docente' ? undefined : splitRecommendations.find((item) => item.shiftId === params.turno);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Planeamento</p>
        <h1>Alterações ao horário</h1>
        <p className="max-w-3xl text-sm text-slate-600">Teste alterações e guarde-as como uma nova versão, sem alterar o horário principal.</p>
      </header>

      {schedules.length === 0 ? (
        <section className="rounded-xl border border-blue-200 bg-blue-50 p-6">
          <h2 className="text-lg font-semibold text-slate-950">Importe um horário para experimentar alterações</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">As alterações serão simuladas sobre o horário carregado e guardadas como uma versão separada.</p>
          <Link href="/importar" className="mt-4 inline-flex rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Importar horário</Link>
        </section>
      ) : (
        <ScenarioSimulator
          key={`${params.turno ?? ''}-${initialKind}`}
          shifts={shifts.map((s) => ({ id: s.id, name: s.name, acronym: s.course.acronym, enrolled: s.enrolledStudents }))}
          professors={professors}
          recommendations={splitRecommendations}
          initialShiftId={params.turno ?? ''}
          initialKind={initialKind}
          initialRecommendation={initialRecommendation}
        />
      )}

      <div className="space-y-3">
        <div><h2>Versões guardadas ({schedules.length})</h2><p className="mt-1 text-sm text-slate-600">Consulte os horários simulados.</p></div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
              <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">Tipo</th><th className="px-4 py-3">Criada em</th><th className="px-4 py-3">Aulas</th><th className="px-4 py-3">Alertas</th><th className="px-4 py-3">Ação</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedules.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-6 text-sm text-slate-500">Ainda não existem versões de horário guardadas.</td></tr>
              ) : schedules.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">{s.name}</td>
                  <td className="px-4 py-3">{s.isMain ? <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Principal</span> : <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">Simulação</span>}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">{s.createdAt.toLocaleDateString('pt-PT')}</td>
                  <td className="px-4 py-3 tabular-nums">{s._count.lessons.toLocaleString('pt-PT')}</td>
                  <td className="px-4 py-3 tabular-nums">{violationsOf(s.id).toLocaleString('pt-PT')}</td>
                  <td className="px-4 py-3">{s.isMain ? <span className="text-xs text-slate-400">Em utilização</span> : <Link href={`/horarios?cenario=${encodeURIComponent(s.id)}`} className="text-xs font-semibold text-blue-700 hover:underline">Abrir horário →</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
