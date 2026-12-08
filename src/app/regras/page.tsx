import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getMainSchedule } from '@/lib/scheduleData';
import { RuleEditor } from '@/components/RuleEditor';
import { getRuleLabel, getRuleDescription, getSeverityLabel, getRuleTypeLabel } from '@/lib/timetable/uiLabels';

// @next-codemod-ignore
export const instant = false;

const PAGE_SIZE = 40;
type SearchParams = { tipo?: string; pagina?: string };

export default async function RegrasPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filter = params.tipo === 'erros' || params.tipo === 'avisos' ? params.tipo : 'todos';
  const requestedPage = Math.max(1, Number(params.pagina) || 1);
  const schedule = await getMainSchedule();
  const scheduleId = schedule?.id ?? '';
  const severity = filter === 'erros' ? 'ERRO' : filter === 'avisos' ? 'AVISO' : undefined;
  const violationWhere = { scheduleId, ...(severity ? { severity } : {}) };

  const [rules, violationsTotal, errorsTotal, warningsTotal, filteredTotal] = await Promise.all([
    prisma.rule.findMany({ orderBy: { name: 'asc' } }),
    prisma.violation.count({ where: { scheduleId } }),
    prisma.violation.count({ where: { scheduleId, severity: 'ERRO' } }),
    prisma.violation.count({ where: { scheduleId, severity: 'AVISO' } }),
    prisma.violation.count({ where: violationWhere }),
  ]);
  const totalPages = Math.max(1, Math.ceil(filteredTotal / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const violations = schedule ? await prisma.violation.findMany({
    where: violationWhere,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: { lesson: { include: { shift: { include: { course: true } }, room: true, professor: true } } },
    orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
  }) : [];
  const pageUrl = (target: number) => `/regras?tipo=${filter}&pagina=${target}`;

  return (
    <div className="space-y-7">
      <header className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Qualidade do horário</p>
        <h1>Regras e alertas</h1>
        <p className="max-w-3xl text-sm text-slate-600">Acompanhe as situações identificadas e consulte as regras utilizadas na verificação do horário.</p>
      </header>

      {schedule && (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Resumo dos alertas">
          <SummaryCard label="Situações identificadas" value={violationsTotal} tone="text-slate-950" note="Total no horário principal" />
          <SummaryCard label="A corrigir" value={errorsTotal} tone="text-rose-700" note="Regras obrigatórias" />
          <SummaryCard label="A rever" value={warningsTotal} tone="text-amber-700" note="Recomendações de melhoria" />
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2>Situações detetadas</h2>
            <p className="mt-1 text-sm text-slate-600">{!schedule ? 'Os alertas serão apresentados depois de importar um horário.' : `${filteredTotal.toLocaleString('pt-PT')} situações nesta seleção.`}</p>
          </div>
          {schedule && <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {([['todos', 'Todas'], ['erros', 'A corrigir'], ['avisos', 'A rever']] as const).map(([key, label]) => <Link key={key} href={`/regras?tipo=${key}`} className={`rounded-md px-3 py-2 text-xs font-semibold no-underline ${filter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{label}</Link>)}
          </div>}
        </div>
        {!schedule ? (
          <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-xl text-sm text-slate-600">Ainda não existe um horário carregado. Importe os dados para identificar situações que precisam de atenção.</p>
            <Link href="/importar" className="inline-flex w-fit shrink-0 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white">Importar horário</Link>
          </div>
        ) : violations.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-emerald-800">
            <strong>{filter === 'todos' ? 'Não foram encontradas situações.' : 'Não existem situações nesta categoria.'}</strong>
            <p className="mt-1">{filter === 'todos' ? 'O horário está conforme as regras atualmente ativas.' : 'Experimente consultar as restantes situações.'}</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="divide-y divide-slate-100">
              {violations.map((violation) => (
                <article key={violation.id} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${violation.severity === 'ERRO' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>{getSeverityLabel(violation.severity)}</span>
                    <span className="text-sm font-bold text-slate-900">{getRuleLabel(violation.ruleCode)}</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">{violation.description}</p>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                    <span>{violation.lesson.shift.course.acronym} · {violation.lesson.shift.name}</span>
                    {violation.ruleCode === 'PROFESSOR_OVERLAP' && <span>Docente: {violation.lesson.professor?.name ?? 'Por atribuir'}</span>}
                    {violation.ruleCode !== null && ['ROOM_OVERLAP', 'ROOM_CAPACITY', 'ROOM_TYPE', 'MISSING_ROOM'].includes(violation.ruleCode) && <span>Sala: {violation.lesson.room?.name ?? 'Por atribuir'}</span>}
                  </div>
                  <div className="mt-3">
                    {violation.ruleCode !== null && ['ROOM_OVERLAP', 'ROOM_CAPACITY', 'ROOM_TYPE', 'MISSING_ROOM'].includes(violation.ruleCode) ? (
                      <Link href="/alocacao" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 hover:underline">Analisar atribuição de salas <span aria-hidden="true">→</span></Link>
                    ) : violation.ruleCode === 'PROFESSOR_OVERLAP' ? (
                      <Link href={`/mudancas?acao=docente&turno=${encodeURIComponent(violation.lesson.shiftId)}`} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 hover:underline">Avaliar mudança de docente <span aria-hidden="true">→</span></Link>
                    ) : (
                      <Link href={`/horarios?problemas=1&q=${encodeURIComponent(violation.lesson.shift.course.acronym)}`} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 hover:underline">Consultar aula no horário <span aria-hidden="true">→</span></Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <span className="text-xs text-slate-500">A mostrar {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredTotal)} de {filteredTotal.toLocaleString('pt-PT')}</span>
              <div className="flex gap-2"><Link href={page > 1 ? pageUrl(page - 1) : '#'} aria-disabled={page <= 1} className="pagination-link">← Anterior</Link><Link href={page < totalPages ? pageUrl(page + 1) : '#'} aria-disabled={page >= totalPages} className="pagination-link">Seguinte →</Link></div>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div><h2>Regras do horário</h2><p className="mt-1 text-sm text-slate-600">As regras obrigatórias têm de ser cumpridas. As recomendáveis ajudam a identificar melhorias possíveis.</p></div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {rules.map((rule) => (
            <article key={rule.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${rule.severity === 'ERRO' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>{getRuleTypeLabel(rule.severity)}</span>
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${rule.isActive ? 'text-emerald-700' : 'text-slate-500'}`}><span className={`h-2 w-2 rounded-full ${rule.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`} />{rule.isActive ? 'Ativa' : 'Desativada'}</span>
              </div>
              <h3 className="mt-3 text-base font-semibold text-slate-950">{getRuleLabel(rule.code)}</h3>
              <p className="mt-1 text-sm text-slate-600">{getRuleDescription(rule.code)}</p>
              <RuleEditor ruleId={rule.id} ruleCode={rule.code} isActive={rule.isActive} parameters={rule.parameters} />
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function SummaryCard({ label, value, tone, note }: { label: string; value: number; tone: string; note: string }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-semibold text-slate-500">{label}</p><p className={`mt-2 text-3xl font-bold tabular-nums ${tone}`}>{value.toLocaleString('pt-PT')}</p><p className="mt-1 text-[11px] text-slate-500">{note}</p></div>;
}
