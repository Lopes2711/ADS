import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getMainSchedule } from '@/lib/scheduleData';
import { getRuleLabel } from '@/lib/timetable/uiLabels';

// @next-codemod-ignore
export const instant = false;

const PAGE_SIZE = 100;

type SearchParams = { pagina?: string; problemas?: string; q?: string; cenario?: string };

export default async function HorariosPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const requestedPage = Math.max(1, Number(params.pagina) || 1);
  const onlyProblems = params.problemas === '1';
  const query = (params.q ?? '').trim();
  const mainSchedule = await getMainSchedule();
  const schedule = params.cenario
    ? await prisma.schedule.findUnique({ where: { id: params.cenario } })
    : mainSchedule;

  if (!schedule) {
    return (
      <div className="space-y-6">
        <header>
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-blue-700">Planeamento</p>
          <h1>Horários e aulas</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">Consulte as aulas, pesquise unidades curriculares e acompanhe as situações identificadas.</p>
        </header>
        <section className="rounded-xl border border-blue-200 bg-white p-7 shadow-sm">
          <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-2xl" aria-hidden="true">▦</div>
          <h2>{params.cenario ? 'Esta versão do horário já não está disponível' : 'Ainda não existe um horário carregado'}</h2>
          <p className="mt-2 max-w-xl text-sm text-slate-600">{params.cenario ? 'A versão selecionada não foi encontrada. Volte à lista de versões para escolher outra.' : 'Importe o ficheiro de horários e o catálogo de salas para começar a consultar as aulas.'}</p>
          {params.cenario ? <Link href="/mudancas" className="mt-5 inline-flex items-center rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white">Ver versões guardadas <span className="ml-2">→</span></Link> : <Link href="/importar" className="mt-5 inline-flex items-center rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white">Importar horário <span className="ml-2">→</span></Link>}
        </section>
      </div>
    );
  }

  const where = {
    scheduleId: schedule.id,
    ...(onlyProblems ? { violations: { some: {} } } : {}),
    ...(query ? {
      OR: [
        { shift: { is: { name: { contains: query } } } },
        { shift: { is: { course: { is: { acronym: { contains: query } } } } } },
        { shift: { is: { course: { is: { name: { contains: query } } } } } },
        { professor: { is: { name: { contains: query } } } },
        { room: { is: { name: { contains: query } } } },
      ],
    } : {}),
  };

  const total = await prisma.lesson.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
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

  const getDayName = (d: Date) => ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'][d.getDay()];
  const formatTime = (d: Date) => d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  const pageUrl = (target: number) => {
    const search = new URLSearchParams();
    if (query) search.set('q', query);
    if (onlyProblems) search.set('problemas', '1');
    if (params.cenario) search.set('cenario', params.cenario);
    search.set('pagina', String(target));
    return `/horarios?${search.toString()}`;
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Planeamento</p>
        <h1>Horários e aulas</h1>
        <p className="max-w-3xl text-sm text-slate-600">Consulte as aulas do horário selecionado, encontre rapidamente uma unidade curricular ou identifique as aulas que precisam de atenção.</p>
        <div className="flex flex-wrap items-center gap-2 pt-1"><p className="text-xs font-semibold text-slate-500">{schedule.name}</p>{params.cenario && <><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-800">Cenário guardado</span><Link href="/mudancas" className="text-xs font-semibold text-blue-700 hover:underline">Voltar às versões</Link></>}</div>
      </header>

      <form action="/horarios" method="get" className="schedule-toolbar">
        {params.cenario && <input type="hidden" name="cenario" value={params.cenario} />}
        <div className="schedule-search">
          <label htmlFor="schedule-search">Pesquisar aulas</label>
          <input id="schedule-search" name="q" type="search" defaultValue={query} placeholder="Unidade curricular, turno, docente ou sala…" />
        </div>
        <div className="schedule-filter">
          <label htmlFor="schedule-status">Estado das aulas</label>
          <select id="schedule-status" name="problemas" defaultValue={onlyProblems ? '1' : '0'}>
            <option value="0">Todas as aulas</option>
            <option value="1">Apenas aulas com alertas</option>
          </select>
        </div>
        <button type="submit" className="toolbar-submit">Pesquisar</button>
        {(query || onlyProblems) && <Link href={params.cenario ? `/horarios?cenario=${encodeURIComponent(params.cenario)}` : '/horarios'} className="inline-flex min-h-10 items-center px-2 text-xs font-semibold text-slate-500 hover:text-slate-800">Limpar filtros</Link>}
      </form>

      <div className="schedule-result-line">
        <span><strong className="text-slate-800">{total.toLocaleString('pt-PT')}</strong> {onlyProblems ? 'aulas com alertas' : 'aulas encontradas'}{query ? ` para “${query}”` : ''} · Página {page} de {totalPages}</span>
        <div className="flex items-center gap-2">
          <Link href={page > 1 ? pageUrl(page - 1) : '#'} aria-disabled={page <= 1} className="pagination-link">← Anterior</Link>
          <Link href={page < totalPages ? pageUrl(page + 1) : '#'} aria-disabled={page >= totalPages} className="pagination-link">Seguinte →</Link>
        </div>
      </div>

      {lessons.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-lg text-slate-500" aria-hidden="true">⌕</div>
          <h2>Não foram encontradas aulas</h2>
          <p className="mt-2 text-sm text-slate-600">Experimente alterar os termos de pesquisa ou remover os filtros.</p>
          <Link href={params.cenario ? `/horarios?cenario=${encodeURIComponent(params.cenario)}` : '/horarios'} className="mt-4 inline-flex text-sm font-semibold text-blue-700 hover:underline">Limpar pesquisa</Link>
        </section>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Dia e hora</th>
                  <th className="px-4 py-3">Unidade curricular</th>
                  <th className="px-4 py-3">Turno e inscritos</th>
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
                    <tr key={lesson.id}>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{getDayName(startTime)}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{formatTime(startTime)} – {formatTime(endTime)}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-800">{lesson.shift.course.acronym}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{lesson.shift.course.name}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="font-medium text-slate-800">{lesson.shift.name}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{lesson.shift.enrolledStudents} inscritos{lesson.shift.roomTypeReq ? ` · ${lesson.shift.roomTypeReq}` : ''}</div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{lesson.professor?.name ?? <span className="italic text-slate-400">Por atribuir</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        {lesson.room ? <><div className="font-medium text-slate-800">{lesson.room.name}</div><div className="mt-0.5 text-xs text-slate-500">{lesson.room.capacity} lugares</div></> : <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">Por atribuir</span>}
                      </td>
                      <td className="px-4 py-3.5">
                        {hasViolations ? (
                          <div className="flex max-w-[230px] flex-wrap gap-1.5">
                            {lesson.violations.slice(0, 2).map((violation) => <span key={violation.id} className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${violation.severity === 'ERRO' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`} title={violation.description}>{getRuleLabel(violation.ruleCode)}</span>)}
                            {lesson.violations.length > 2 && <span className="px-1 py-1 text-[11px] text-slate-500">+{lesson.violations.length - 2}</span>}
                          </div>
                        ) : <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Sem alertas</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && <div className="flex justify-end gap-2"><Link href={page > 1 ? pageUrl(page - 1) : '#'} aria-disabled={page <= 1} className="pagination-link">← Anterior</Link><Link href={page < totalPages ? pageUrl(page + 1) : '#'} aria-disabled={page >= totalPages} className="pagination-link">Seguinte →</Link></div>}
    </div>
  );
}
