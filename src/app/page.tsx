import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getMainSchedule } from '@/lib/scheduleData';
import { getRuleLabel, getSeverityLabel } from '@/lib/timetable/uiLabels';

// @next-codemod-ignore
export const instant = false;

export default async function HomePage() {
  const schedule = await getMainSchedule();
  const scheduleId = schedule?.id ?? '';
  const [lessonsCount, coursesCount, roomsCount, violations, errorsCount, warningsCount, roomIssuesCount, professorConflictsCount] = await Promise.all([
    prisma.lesson.count({ where: { scheduleId } }),
    prisma.course.count(),
    prisma.room.count(),
    prisma.violation.findMany({
      where: { scheduleId },
      take: 6,
      include: { lesson: { include: { shift: { include: { course: true } } } } },
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.violation.count({ where: { scheduleId, severity: 'ERRO' } }),
    prisma.violation.count({ where: { scheduleId, severity: 'AVISO' } }),
    prisma.violation.count({ where: { scheduleId, ruleCode: { in: ['ROOM_OVERLAP', 'ROOM_CAPACITY', 'ROOM_TYPE', 'MISSING_ROOM'] } } }),
    prisma.violation.count({ where: { scheduleId, ruleCode: 'PROFESSOR_OVERLAP' } }),
  ]);
  const violationsTotal = errorsCount + warningsCount;
  const otherIssuesCount = Math.max(0, violationsTotal - roomIssuesCount - professorConflictsCount);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-blue-700">Painel de controlo</p>
          <h1>Gestão de horários</h1>
          <p className="mt-3 text-sm text-slate-600">Acompanhe a qualidade do horário, organize a atribuição de salas e avalie alterações antes de as guardar.</p>
        </div>
        {schedule && <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"><span className="h-2 w-2 rounded-full bg-emerald-500" />{schedule.name}</div>}
      </header>

      {!schedule ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="grid gap-6 p-7 md:grid-cols-[1fr_auto] md:items-center md:p-9">
            <div className="max-w-2xl">
              <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-800">Primeiro passo</span>
              <h2 className="mt-4 text-xl font-bold text-slate-950">Importe os dados para começar</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Carregue o ficheiro de horários e o catálogo de salas. A aplicação organiza a informação e verifica automaticamente as regras definidas.</p>
              <Link href="/importar" className="mt-5 inline-flex items-center rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white">Importar horário <span className="ml-2">→</span></Link>
            </div>
            <div className="hidden h-36 w-36 place-items-center rounded-full bg-blue-50 text-6xl text-blue-700 md:grid" aria-hidden="true">▦</div>
          </div>
          <div className="grid border-t border-slate-100 bg-slate-50 sm:grid-cols-3">
            <SetupStep number="01" title="Importar" description="Horário e catálogo de salas" />
            <SetupStep number="02" title="Verificar" description="Regras e alertas identificados" />
            <SetupStep number="03" title="Melhorar" description="Salas e alterações ao horário" />
          </div>
        </section>
      ) : (
        <>
          <section aria-label="Resumo do horário" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <SummaryCard label="Aulas no horário" value={lessonsCount} note="Registos carregados" mark="A" />
            <SummaryCard label="Unidades curriculares" value={coursesCount} note="UC representadas" mark="UC" />
            <SummaryCard label="Salas disponíveis" value={roomsCount} note="No catálogo de salas" mark="S" />
            <SummaryCard label="Situações identificadas" value={violationsTotal} note={errorsCount ? `${errorsCount.toLocaleString('pt-PT')} a corrigir · ${warningsCount.toLocaleString('pt-PT')} a rever` : 'Sem problemas obrigatórios'} mark="!" alert={violationsTotal > 0} />
          </section>

          <section className="space-y-4">
            <div>
              <h2>Próximas ações recomendadas</h2>
              <p className="mt-1 text-sm text-slate-600">As situações identificadas encaminham para a tarefa mais adequada.</p>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {roomIssuesCount > 0 && (
                <ActionCard
                  title="Rever a atribuição de salas"
                  description={`${roomIssuesCount.toLocaleString('pt-PT')} situações relacionadas com salas. Procure alternativas que respeitem a capacidade, as características e a disponibilidade.`}
                  action="Analisar salas"
                  href="/alocacao"
                />
              )}
              {professorConflictsCount > 0 && (
                <ActionCard
                  title="Resolver conflitos de docentes"
                  description={`${professorConflictsCount.toLocaleString('pt-PT')} situações de aulas atribuídas ao mesmo docente em simultâneo. Teste uma alteração antes de a guardar.`}
                  action="Avaliar alterações"
                  href="/mudancas?acao=docente"
                />
              )}
              {otherIssuesCount > 0 && (
                <ActionCard
                  title="Analisar outras situações"
                  description={`${otherIssuesCount.toLocaleString('pt-PT')} situações relacionadas com duração, sobreposição de turmas ou enquadramento do horário.`}
                  action="Ver alertas"
                  href="/regras"
                />
              )}
              {violationsTotal === 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">Não há situações por tratar nas regras atualmente ativas.</div>
              )}
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div><h2>Áreas de trabalho</h2><p className="mt-1 text-sm text-slate-600">Escolha uma tarefa para continuar.</p></div>
            </div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <ModuleLink href="/horarios" title="Consultar horários" description="Pesquise aulas, unidades curriculares, turnos, docentes e salas." icon="▦" number="01" />
              <ModuleLink href="/regras" title="Ver regras e alertas" description="Identifique situações a corrigir e reveja as regras aplicadas." icon="✓" number="02" />
              <ModuleLink href="/alocacao" title="Organizar salas" description="Encontre salas compatíveis com as necessidades e horários das aulas." icon="⌂" number="03" />
              <ModuleLink href="/mudancas" title="Simular alterações" description="Experimente desdobramentos e mudanças de docente sem alterar o horário principal." icon="↗" number="04" />
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div><h2>Acompanhamento da qualidade</h2><p className="mt-1 text-sm text-slate-600">Resumo das situações encontradas no horário principal.</p></div>
              <Link href="/regras" className="text-sm font-semibold text-blue-700 hover:underline">Ver todas as situações →</Link>
            </div>
            {violationsTotal === 0 ? (
              <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800"><span className="grid h-9 w-9 place-items-center rounded-full bg-white text-lg">✓</span><span><strong>Não foram encontradas situações.</strong><br />O horário está conforme as regras atualmente ativas.</span></div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {violations.map((violation) => (
                  <article key={violation.id} className="flex flex-col gap-2 border-b border-slate-100 p-4 last:border-b-0 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${violation.severity === 'ERRO' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>{getSeverityLabel(violation.severity)}</span><strong className="text-sm text-slate-900">{getRuleLabel(violation.ruleCode)}</strong></div>
                      <p className="mt-2 text-sm text-slate-600">{violation.description}</p>
                      <p className="mt-1 text-xs text-slate-500">{violation.lesson.shift.course.acronym} · {violation.lesson.shift.name}</p>
                    </div>
                  </article>
                ))}
                {violationsTotal > violations.length && <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-500">A mostrar {violations.length} das {violationsTotal.toLocaleString('pt-PT')} situações identificadas.</div>}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function ActionCard({ title, description, action, href }: { title: string; description: string; action: string; href: string }) {
  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
      <div className="min-w-0"><h3 className="text-sm font-bold text-slate-900">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{description}</p></div>
      <Link href={href} className="inline-flex shrink-0 items-center justify-center rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800">{action} →</Link>
    </div>
  );
}

function SummaryCard({ label, value, note, mark, alert = false }: { label: string; value: number; note: string; mark: string; alert?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-2"><p className="text-xs font-semibold text-slate-500">{label}</p><span className={`grid h-8 min-w-8 place-items-center rounded-lg px-1 text-xs font-extrabold ${alert ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-800'}`}>{mark}</span></div>
      <p className={`mt-3 text-3xl font-bold tracking-tight tabular-nums ${alert ? 'text-amber-800' : 'text-slate-950'}`}>{value.toLocaleString('pt-PT')}</p>
      <p className="mt-1 text-[11px] text-slate-500">{note}</p>
    </div>
  );
}

function SetupStep({ number, title, description }: { number: string; title: string; description: string }) {
  return <div className="flex items-start gap-3 p-4"><span className="text-xs font-extrabold tracking-wider text-blue-700">{number}</span><div><p className="text-sm font-bold text-slate-800">{title}</p><p className="mt-0.5 text-xs text-slate-500">{description}</p></div></div>;
}

function ModuleLink({ href, title, description, icon, number }: { href: string; title: string; description: string; icon: string; number: string }) {
  return (
    <Link href={href} className="group flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-xl font-semibold text-blue-800">{icon}</span>
      <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-3"><strong className="text-sm font-bold text-slate-900 group-hover:text-blue-800">{title}</strong><span className="text-[10px] font-bold tracking-wider text-slate-400">{number}</span></span><span className="mt-1 block text-xs leading-5 text-slate-600">{description}</span></span>
      <span className="mt-1 text-sm text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-700">→</span>
    </Link>
  );
}
