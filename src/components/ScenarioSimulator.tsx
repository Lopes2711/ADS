'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createScenarioAction, simulateChangesAction } from '@/app/actions';
import type { Change, ChangeImpact } from '@/lib/timetable/scenario';
import { getRuleLabel } from '@/lib/timetable/uiLabels';
import type { SplitRecommendation } from '@/lib/timetable/splitRecommendations';

interface ShiftOption { id: string; name: string; acronym: string; enrolled: number }
interface ProfessorOption { id: string; name: string }
type Sim = Awaited<ReturnType<typeof simulateChangesAction>>;

const countChange = (n: number) => n > 0 ? `+${n}` : String(n);

export function ScenarioSimulator({
  shifts,
  professors,
  recommendations = [],
  initialShiftId = '',
  initialKind = 'splitShift',
  initialRecommendation,
}: {
  shifts: ShiftOption[];
  professors: ProfessorOption[];
  recommendations?: SplitRecommendation[];
  initialShiftId?: string;
  initialKind?: 'splitShift' | 'changeProfessor';
  initialRecommendation?: SplitRecommendation;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const simulationFormRef = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<'splitShift' | 'changeProfessor'>(initialRecommendation ? 'splitShift' : initialKind);
  const [shiftId, setShiftId] = useState(initialRecommendation?.shiftId ?? initialShiftId);
  const [parts, setParts] = useState(initialRecommendation?.parts ?? 2);
  const [sameProf, setSameProf] = useState(false);
  const [autoRooms, setAutoRooms] = useState(true);
  const [profId, setProfId] = useState('');
  const [newProf, setNewProf] = useState('');
  const [changes, setChanges] = useState<{ change: Change; label: string }[]>(() => initialRecommendation ? [{
    change: { kind: 'splitShift', shiftId: initialRecommendation.shiftId, parts: initialRecommendation.parts, professorForNewParts: 'none', autoRooms: true },
    label: `Desdobrar ${initialRecommendation.courseAcronym} · ${initialRecommendation.shiftName} em ${initialRecommendation.parts} partes (${initialRecommendation.partSizes.join(' + ')})`,
  }] : []);
  const [sim, setSim] = useState<Sim | null>(null);
  const [scenarioName, setScenarioName] = useState('');
  const [message, setMessage] = useState<string | null>(() => initialRecommendation
    ? 'A proposta para este turno foi preparada com base nas salas disponíveis. Avalie o impacto antes de guardar uma nova versão.'
    : initialShiftId && initialKind === 'changeProfessor'
      ? 'O turno foi selecionado. Escolha o novo docente e avalie o impacto antes de guardar uma nova versão.'
      : initialShiftId
        ? 'O turno foi selecionado, mas não existe uma proposta automática que garanta salas para todas as partes. Pode consultar as opções de sala ou preparar uma simulação manual.'
        : null);
  const [visibleRecommendationCount, setVisibleRecommendationCount] = useState(12);

  const selectedShift = shifts.find((shift) => shift.id === shiftId);

  const prepareRecommendedSplit = (recommendation: SplitRecommendation) => {
    const label = `Desdobrar ${recommendation.courseAcronym} · ${recommendation.shiftName} em ${recommendation.parts} partes (${recommendation.partSizes.join(' + ')})`;
    setKind('splitShift');
    setShiftId(recommendation.shiftId);
    setParts(recommendation.parts);
    setSameProf(false);
    setAutoRooms(true);
    setChanges([{
      change: {
        kind: 'splitShift',
        shiftId: recommendation.shiftId,
        parts: recommendation.parts,
        professorForNewParts: 'none',
        autoRooms: true,
      },
      label,
    }]);
    setSim(null);
    setScenarioName('');
    setMessage('Proposta preparada. Avalie o impacto para continuar.');
    simulationFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const addChange = () => {
    setMessage(null);
    const shift = selectedShift;
    if (!shift) return setMessage('Seleciona o turno que pretendes alterar.');
    if (kind === 'splitShift') {
      if (!Number.isInteger(parts) || parts < 2 || parts > 6) return setMessage('O número de turnos deve estar entre 2 e 6.');
      setChanges((c) => [...c, { change: { kind, shiftId: shift.id, parts, professorForNewParts: sameProf ? 'same' : 'none', autoRooms }, label: `Desdobrar ${shift.name} em ${parts}` }]);
    } else {
      const name = newProf.trim();
      const id = name ? `new:${name}` : profId;
      if (!id) return setMessage('Escolhe um docente ou escreve o nome de um novo.');
      const pname = name || professors.find((p) => p.id === profId)?.name || null;
      setChanges((c) => [...c, { change: { kind, shiftId: shift.id, professorId: id, professorName: pname }, label: `Docente de ${shift.name} → ${pname}` }]);
    }
    setShiftId('');
    setSim(null);
  };

  const simulate = () =>
    start(async () => {
      setMessage('A avaliar o impacto da alteração…');
      try {
        setSim(await simulateChangesAction(changes.map((c) => c.change)));
        setMessage('Avaliação concluída. Reveja os resultados antes de guardar.');
      } catch (error) {
        const knownMessage = error instanceof Error && [
          'Adiciona pelo menos uma mudança.',
          'Não existe horário. Importa os CSV primeiro.',
          'Nenhuma aula encontrada para a mudança de docente.',
          'Turno não encontrado no horário.',
        ].includes(error.message);
        setMessage(knownMessage && error instanceof Error
          ? error.message
          : 'Não foi possível avaliar as alterações. Verifique os dados e tente novamente.');
      }
    });

  const save = () =>
    start(async () => {
      setMessage('A guardar a nova versão…');
      try {
        const r = await createScenarioAction(scenarioName, changes.map((c) => c.change));
        setMessage(`Nova versão guardada. Foram encontradas ${r.violations} situações a rever.`);
        setChanges([]); setSim(null); setScenarioName('');
        router.refresh();
      } catch {
        setMessage('Não foi possível guardar esta versão. Tente novamente.');
      }
    });

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-blue-700">Análise automática</p>
          <h2>Turnos que podem beneficiar de desdobramento</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">Sugestões para turnos sem sala individual adequada, com salas livres para todas as partes.</p>
          {recommendations.length > 0 && <p className="text-xs font-medium text-slate-500">Foram identificados {recommendations.length} turnos com uma alternativa de desdobramento viável.</p>}
        </div>
        {recommendations.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Não existem desdobramentos viáveis com as salas disponíveis.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 xl:grid-cols-2">
              {recommendations.slice(0, visibleRecommendationCount).map((recommendation) => (
                <article key={recommendation.shiftId} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-950">{recommendation.courseAcronym} · {recommendation.shiftName}</h3>
                      <p className="mt-1 text-sm text-slate-600">{recommendation.enrolled.toLocaleString('pt-PT')} inscritos · {recommendation.lessonCount} aulas</p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">Possível desdobramento</span>
                  </div>
                  <div className="mt-3 rounded-lg bg-slate-50 p-3">
                    <p className="text-sm font-semibold text-slate-900">Proposta: {recommendation.parts} partes de {recommendation.partSizes.join(' + ')}</p>
                    <p className="mt-1 text-sm text-slate-600">Sem sala adequada em {recommendation.sessionsWithoutSingleRoom} de {recommendation.lessonCount} sessões. Salas livres: {recommendation.smallestAvailableCapacity}–{recommendation.largestAvailableCapacity} lugares.</p>
                    <p className="mt-2 text-sm font-medium text-slate-700">Exemplo · {recommendation.exampleDate}, {recommendation.exampleTime}</p>
                    <ul className="mt-1 space-y-1 text-xs text-slate-700">
                      {recommendation.exampleRooms.map((room) => (
                        <li key={`${room.shiftName}-${room.roomName}`} className="flex flex-wrap justify-between gap-2">
                          <span>{room.shiftName} · {room.enrolled} estudantes</span>
                          <strong>{room.roomName} ({room.roomCapacity ?? '—'} lugares)</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => prepareRecommendedSplit(recommendation)}
                    className="mt-3 inline-flex w-full items-center justify-center rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
                  >
                    Preparar esta simulação
                  </button>
                </article>
              ))}
            </div>
            {recommendations.length > visibleRecommendationCount && (
              <button type="button" onClick={() => setVisibleRecommendationCount((count) => count + 12)} className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Mostrar mais {Math.min(12, recommendations.length - visibleRecommendationCount)} propostas
              </button>
            )}
          </div>
        )}
      </section>

      <div ref={simulationFormRef} className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 scroll-mt-24">
      <div>
        <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-blue-700">Simulação segura</p>
        <h2>Preparar uma alteração</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">Prepare um desdobramento ou altere o docente. O horário principal só muda quando guardar uma nova versão.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 text-sm">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">O que pretende alterar?</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="border border-slate-300 rounded px-2 py-1.5 w-full">
            <option value="splitShift">Desdobrar turno</option>
            <option value="changeProfessor">Mudar docente de um turno</option>
          </select>
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">Turno a alterar</span>
          <select value={shiftId} onChange={(event) => { setShiftId(event.target.value); setSim(null); setMessage(null); }} className="w-full border border-slate-300 rounded-md px-3 py-2" disabled={shifts.length === 0}>
            <option value="">Seleciona um turno…</option>
            {shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.acronym} · {shift.name} ({shift.enrolled} inscritos)</option>)}
          </select>
        </label>

        {kind === 'splitShift' ? (
          <div className="sm:col-span-2 flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">Número de turnos resultantes
              <input type="number" min={2} max={6} value={parts} onChange={(e) => setParts(Number(e.target.value))} className="w-20 rounded-md border border-slate-300 px-2 py-1.5" />
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={sameProf} onChange={(e) => setSameProf(e.target.checked)} />Manter o docente nos novos turnos</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={autoRooms} onChange={(e) => setAutoRooms(e.target.checked)} />Procurar salas para os novos turnos</label>
          </div>
        ) : (
          <div className="sm:col-span-2 grid sm:grid-cols-2 gap-3">
            <select value={profId} onChange={(e) => { setProfId(e.target.value); setNewProf(''); }} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Docente existente…</option>
              {professors.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input value={newProf} onChange={(e) => { setNewProf(e.target.value); if (e.target.value) setProfId(''); }} placeholder="Ou escreva o nome de um novo docente" className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
        )}
      </div>

      <button onClick={addChange} disabled={pending || !shiftId || (kind === 'splitShift' && (!Number.isInteger(parts) || parts < 2 || parts > 6)) || (kind === 'changeProfessor' && !profId && !newProf.trim())} className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">Adicionar à simulação</button>

      {changes.length > 0 && (
        <div className="space-y-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4"><p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Alterações preparadas ({changes.length})</p><ol className="space-y-2 text-sm">
            {changes.map((c, i) => (
              <li key={i}>{c.label}{' '}
                <button onClick={() => { setChanges((l) => l.filter((_, j) => j !== i)); setSim(null); }} className="ml-2 text-xs font-medium text-rose-700 hover:underline cursor-pointer">Remover</button>
              </li>
            ))}
          </ol></div>
          <button onClick={simulate} disabled={pending} className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">
            {pending ? 'A avaliar impacto…' : 'Avaliar alterações'}
          </button>
        </div>
      )}

      {message && <p role="status" aria-live="polite" className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{message}</p>}

      {sim && (
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <div>
            <h3 className="font-semibold text-slate-950">Impacto no horário</h3>
            <p className="mt-1 text-sm text-slate-600">Comparação entre o horário atual e o resultado das alterações propostas.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ComparisonCard label="Problemas a corrigir" before={sim.baseTotals.errors} after={sim.finalTotals.errors} tone="rose" />
            <ComparisonCard label="Pontos a rever" before={sim.baseTotals.warnings} after={sim.finalTotals.warnings} tone="amber" />
          </div>
          {sim.impacts.map((imp, i) => <ImpactCard key={i} index={i + 1} impact={imp} />)}
          <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row">
            <input value={scenarioName} onChange={(e) => setScenarioName(e.target.value)} placeholder="Nome desta versão (opcional)" className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm" />
            <button onClick={save} disabled={pending || !sim} className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60">Guardar como cenário</button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

function ComparisonCard({ label, before, after, tone }: { label: string; before: number; after: number; tone: 'rose' | 'amber' }) {
  const improved = after < before;
  const worsened = after > before;
  const valueTone = tone === 'rose'
    ? (worsened ? 'text-rose-700' : improved ? 'text-emerald-700' : 'text-slate-950')
    : (worsened ? 'text-amber-700' : improved ? 'text-emerald-700' : 'text-slate-950');
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm text-slate-600">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${valueTone}`}>{before.toLocaleString('pt-PT')} <span className="text-slate-400">→</span> {after.toLocaleString('pt-PT')}</p>
    </div>
  );
}

function ImpactCard({ index, impact }: { index: number; impact: ChangeImpact }) {
  const errorsChange = impact.after.errors - impact.before.errors;
  const warningsChange = impact.after.warnings - impact.before.warnings;
  const worsened = errorsChange > 0 || (errorsChange === 0 && warningsChange > 0);
  const improved = errorsChange < 0 || (errorsChange === 0 && warningsChange < 0);
  const status = worsened ? 'Requer atenção' : improved ? 'Melhorou' : 'Sem alterações';
  const statusStyle = worsened ? 'bg-rose-50 text-rose-700' : improved ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600';

  return (
    <article className="rounded-lg border border-slate-200 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-semibold leading-6 text-slate-900"><span className="mr-2 text-slate-400">{index}.</span>{impact.summary}</p>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle}`}>{status}</span>
      </div>
      <p className="text-sm text-slate-600">
        Problemas a corrigir: <b>{impact.before.errors} → {impact.after.errors}</b>
        <span className="mx-2 text-slate-300">·</span>
        Pontos a rever: <b>{impact.before.warnings} → {impact.after.warnings}</b>
      </p>
      <details className="rounded-lg border border-slate-100 bg-slate-50 p-3">
        <summary className="text-sm font-semibold text-slate-700">Ver detalhe do impacto</summary>
        <div className="mt-3 space-y-3">
          {impact.deltaByRule.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr><th className="py-2 pr-3">Situação</th><th className="py-2 pr-3">Antes</th><th className="py-2 pr-3">Depois</th><th className="py-2">Diferença</th></tr>
                </thead>
                <tbody>
                  {impact.deltaByRule.map((item) => (
                    <tr key={item.ruleCode} className="border-t border-slate-100">
                      <td className="py-2 pr-3 text-slate-700">{getRuleLabel(item.ruleCode)}</td>
                      <td className="py-2 pr-3 tabular-nums">{item.before}</td>
                      <td className="py-2 pr-3 tabular-nums">{item.after}</td>
                      <td className={`py-2 font-semibold tabular-nums ${item.delta > 0 ? 'text-rose-700' : item.delta < 0 ? 'text-emerald-700' : 'text-slate-500'}`}>{countChange(item.delta)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {impact.introduced.length > 0 && (
            <div className="rounded-md bg-rose-50 p-3">
              <p className="text-sm font-semibold text-rose-800">Situações novas ({impact.introduced.length})</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-rose-900">{impact.introduced.map((item, i) => <li key={i}>{item.description}</li>)}</ul>
            </div>
          )}
          {impact.resolved.length > 0 && (
            <div className="rounded-md bg-emerald-50 p-3">
              <p className="text-sm font-semibold text-emerald-800">Situações resolvidas ({impact.resolved.length})</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-emerald-900">{impact.resolved.map((item, i) => <li key={i}>{item.description}</li>)}</ul>
            </div>
          )}
          {impact.introduced.length === 0 && impact.resolved.length === 0 && (
            <p className="text-sm text-slate-500">Sem novas situações nem situações resolvidas.</p>
          )}
        </div>
      </details>
    </article>
  );
}
