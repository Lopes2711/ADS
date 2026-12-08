'use client';

import { useState, useTransition } from 'react';
import { createScenarioAction, simulateChangesAction } from '@/app/actions';
import type { Change, ChangeImpact } from '@/lib/timetable/scenario';

interface ShiftOption { id: string; name: string; acronym: string; enrolled: number }
interface ProfessorOption { id: string; name: string }
type Sim = Awaited<ReturnType<typeof simulateChangesAction>>;

const delta = (n: number) => (n > 0 ? `+${n}` : String(n));

export function ScenarioSimulator({ shifts, professors }: { shifts: ShiftOption[]; professors: ProfessorOption[] }) {
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<'splitShift' | 'changeProfessor'>('splitShift');
  const [shiftText, setShiftText] = useState('');
  const [parts, setParts] = useState(2);
  const [sameProf, setSameProf] = useState(false);
  const [autoRooms, setAutoRooms] = useState(true);
  const [profId, setProfId] = useState('');
  const [newProf, setNewProf] = useState('');
  const [changes, setChanges] = useState<{ change: Change; label: string }[]>([]);
  const [sim, setSim] = useState<Sim | null>(null);
  const [scenarioName, setScenarioName] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const labelOf = (s: ShiftOption) => `${s.name} — ${s.acronym} (${s.enrolled} inscritos)`;
  const findShift = () => shifts.find((s) => labelOf(s) === shiftText.trim() || s.name === shiftText.trim());

  const addChange = () => {
    setMessage(null);
    const shift = findShift();
    if (!shift) return setMessage('Escolhe um turno da lista.');
    if (kind === 'splitShift') {
      setChanges((c) => [...c, { change: { kind, shiftId: shift.id, parts, professorForNewParts: sameProf ? 'same' : 'none', autoRooms }, label: `Desdobrar ${shift.name} em ${parts}` }]);
    } else {
      const name = newProf.trim();
      const id = name ? `new:${name}` : profId;
      if (!id) return setMessage('Escolhe um docente ou escreve o nome de um novo.');
      const pname = name || professors.find((p) => p.id === profId)?.name || null;
      setChanges((c) => [...c, { change: { kind, shiftId: shift.id, professorId: id, professorName: pname }, label: `Docente de ${shift.name} → ${pname}` }]);
    }
    setSim(null);
  };

  const simulate = () =>
    start(async () => {
      setMessage(null);
      try { setSim(await simulateChangesAction(changes.map((c) => c.change))); }
      catch (e) { setMessage(e instanceof Error ? e.message : 'Falha na simulação.'); }
    });

  const save = () =>
    start(async () => {
      try {
        const r = await createScenarioAction(scenarioName, changes.map((c) => c.change));
        setMessage(`Cenário guardado: ${r.violations} violações, penalização ${r.penalty}.`);
        setChanges([]); setSim(null); setScenarioName('');
      } catch (e) { setMessage(e instanceof Error ? e.message : 'Falha ao guardar o cenário.'); }
    });

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-slate-900">Simulador de mudanças</h2>
        <p className="text-xs text-slate-500 mt-1">As mudanças são simuladas sem alterar o horário real. Depois podes guardá-las como cenário.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 text-sm">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">Tipo de mudança</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="border border-slate-300 rounded px-2 py-1.5 w-full">
            <option value="splitShift">Desdobrar turno</option>
            <option value="changeProfessor">Mudar docente de um turno</option>
          </select>
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">Turno</span>
          <input list="shift-options" value={shiftText} onChange={(e) => setShiftText(e.target.value)} placeholder="Escreve o código do turno…" className="border border-slate-300 rounded px-2 py-1.5 w-full" />
          <datalist id="shift-options">{shifts.map((s) => <option key={s.id} value={labelOf(s)} />)}</datalist>
        </label>

        {kind === 'splitShift' ? (
          <div className="sm:col-span-2 flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2">Partes
              <input type="number" min={2} max={6} value={parts} onChange={(e) => setParts(Number(e.target.value))} className="border border-slate-300 rounded px-2 py-1 w-16" />
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={sameProf} onChange={(e) => setSameProf(e.target.checked)} />Mesmo docente nas novas partes</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={autoRooms} onChange={(e) => setAutoRooms(e.target.checked)} />Sugerir salas para as novas partes</label>
          </div>
        ) : (
          <div className="sm:col-span-2 grid sm:grid-cols-2 gap-3">
            <select value={profId} onChange={(e) => setProfId(e.target.value)} className="border border-slate-300 rounded px-2 py-1.5 text-sm">
              <option value="">Docente existente…</option>
              {professors.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input value={newProf} onChange={(e) => setNewProf(e.target.value)} placeholder="…ou nome de um docente novo" className="border border-slate-300 rounded px-2 py-1.5 text-sm" />
          </div>
        )}
      </div>

      <button onClick={addChange} className="text-xs bg-slate-800 hover:bg-slate-900 text-white font-medium px-3 py-1.5 rounded cursor-pointer">+ Adicionar mudança</button>

      {changes.length > 0 && (
        <div className="space-y-2">
          <ol className="text-sm space-y-1 list-decimal list-inside">
            {changes.map((c, i) => (
              <li key={i}>{c.label}{' '}
                <button onClick={() => { setChanges((l) => l.filter((_, j) => j !== i)); setSim(null); }} className="text-xs text-rose-600 hover:underline cursor-pointer">remover</button>
              </li>
            ))}
          </ol>
          <button onClick={simulate} disabled={pending} className="text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-medium px-3 py-1.5 rounded cursor-pointer">
            {pending ? 'A simular…' : 'Simular impacto'}
          </button>
        </div>
      )}

      {message && <p className="text-sm text-slate-700">{message}</p>}

      {sim && (
        <div className="space-y-4">
          <p className="text-sm">
            Penalização total: <b>{sim.baseTotals.penalty}</b> → <b className={sim.finalTotals.penalty <= sim.baseTotals.penalty ? 'text-emerald-700' : 'text-rose-600'}>{sim.finalTotals.penalty}</b>{' '}
            ({delta(sim.finalTotals.penalty - sim.baseTotals.penalty)})
          </p>
          {sim.impacts.map((imp, i) => <ImpactCard key={i} index={i + 1} impact={imp} />)}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <input value={scenarioName} onChange={(e) => setScenarioName(e.target.value)} placeholder="Nome do cenário" className="border border-slate-300 rounded px-2 py-1.5 text-sm" />
            <button onClick={save} disabled={pending} className="text-xs bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-medium px-3 py-1.5 rounded cursor-pointer">Guardar como cenário</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ImpactCard({ index, impact }: { index: number; impact: ChangeImpact }) {
  const good = impact.penaltyDelta <= 0;
  return (
    <div className="border border-slate-200 rounded p-3 space-y-2 text-xs">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-slate-800"><b>{index}.</b> {impact.summary}</p>
        <span className={`font-bold whitespace-nowrap ${good ? 'text-emerald-700' : 'text-rose-600'}`}>penalização {delta(impact.penaltyDelta)}</span>
      </div>
      {impact.deltaByRule.length > 0 && (
        <table className="w-full text-left">
          <thead className="text-slate-500 uppercase"><tr><th className="py-1">Regra</th><th>Antes</th><th>Depois</th><th>Δ</th></tr></thead>
          <tbody>
            {impact.deltaByRule.map((d) => (
              <tr key={d.ruleCode} className="border-t border-slate-100">
                <td className="py-1">{d.ruleCode}</td><td>{d.before}</td><td>{d.after}</td>
                <td className={d.delta > 0 ? 'text-rose-600 font-semibold' : d.delta < 0 ? 'text-emerald-700 font-semibold' : ''}>{delta(d.delta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {impact.introduced.length > 0 && (
        <div><p className="font-semibold text-rose-600">Violações introduzidas</p>
          <ul className="list-disc list-inside text-slate-700">{impact.introduced.map((v, i) => <li key={i}>{v.description}</li>)}</ul></div>
      )}
      {impact.resolved.length > 0 && (
        <div><p className="font-semibold text-emerald-700">Violações resolvidas</p>
          <ul className="list-disc list-inside text-slate-700">{impact.resolved.map((v, i) => <li key={i}>{v.description}</li>)}</ul></div>
      )}
    </div>
  );
}
