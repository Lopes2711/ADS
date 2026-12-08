'use client';

import { useState, useTransition } from 'react';
import { updateRuleAction } from '@/app/actions';

interface RuleEditorProps {
  ruleId: string;
  isActive: boolean;
  severity: string;
  weight: number;
  parameters: string | null;
}

const pretty = (raw: string | null) => {
  try { return JSON.stringify(JSON.parse(raw || '{}')); } catch { return raw ?? '{}'; }
};

export function RuleEditor(props: RuleEditorProps) {
  const [pending, start] = useTransition();
  const [isActive, setIsActive] = useState(props.isActive);
  const [severity, setSeverity] = useState(props.severity);
  const [weight, setWeight] = useState(props.weight);
  const [parameters, setParameters] = useState(pretty(props.parameters));
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const hasParams = parameters !== '{}';

  const save = () =>
    start(async () => {
      const r = await updateRuleAction(props.ruleId, { isActive, severity, weight, parameters });
      setMessage('error' in r ? { text: r.error, ok: false } : { text: 'Guardado. Violações reavaliadas.', ok: true });
    });

  return (
    <div className="pt-2 mt-2 border-t border-slate-100 space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Ativa
        </label>
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="border border-slate-300 rounded px-1.5 py-1">
          <option value="ERRO">Erro</option>
          <option value="AVISO">Aviso</option>
        </select>
        <label className="flex items-center gap-1.5">
          Peso
          <input type="number" min={0} max={100} value={weight} onChange={(e) => setWeight(Number(e.target.value))} className="border border-slate-300 rounded px-1.5 py-1 w-16" />
        </label>
      </div>
      {hasParams && (
        <label className="block space-y-1">
          <span className="text-slate-500">Parâmetros (JSON)</span>
          <input value={parameters} onChange={(e) => setParameters(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1 font-mono" />
        </label>
      )}
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={pending} className="bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white font-medium px-3 py-1 rounded cursor-pointer">
          {pending ? 'A guardar…' : 'Guardar'}
        </button>
        {message && <span className={message.ok ? 'text-emerald-700' : 'text-rose-600'}>{message.text}</span>}
      </div>
    </div>
  );
}
