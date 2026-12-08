'use client';

import { useState, useTransition } from 'react';
import { applyRoomSuggestionsAction, suggestRoomsAction, type RoomMode, type RoomSuggestionResult } from '@/app/actions';

export function RoomSuggester() {
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<RoomMode>('unassigned');
  const [result, setResult] = useState<RoomSuggestionResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const generate = () =>
    start(async () => {
      setMessage(null);
      try {
        setResult(await suggestRoomsAction(mode));
      } catch (e) {
        setMessage(e instanceof Error ? e.message : 'Falha ao gerar sugestões.');
      }
    });

  const apply = () =>
    start(async () => {
      try {
        const r = await applyRoomSuggestionsAction(mode);
        setMessage(`Sugestões aplicadas: ${r.updated} aulas com sala atribuída${r.cleared ? `, ${r.cleared} libertadas por falta de sala compatível` : ''}.`);
        setResult(null);
      } catch (e) {
        setMessage(e instanceof Error ? e.message : 'Falha ao aplicar sugestões.');
      }
    });

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-slate-900">Sugestão automática de salas</h2>
        <p className="text-xs text-slate-500 mt-1">
          Respeita lotação, característica pedida e disponibilidade; prefere a sala com menos lugares livres e a mesma sala para o mesmo turno.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select value={mode} onChange={(e) => setMode(e.target.value as RoomMode)} className="border border-slate-300 rounded px-2 py-1.5 text-sm">
          <option value="unassigned">Só aulas sem sala</option>
          <option value="all">Re-planear todas as salas</option>
        </select>
        <button onClick={generate} disabled={pending} className="text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-medium px-3 py-1.5 rounded cursor-pointer">
          {pending ? 'A calcular…' : 'Gerar sugestões'}
        </button>
        {result && (
          <button onClick={apply} disabled={pending} className="text-xs bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-medium px-3 py-1.5 rounded cursor-pointer">
            Aplicar sugestões
          </button>
        )}
      </div>

      {mode === 'all' && <p className="text-xs text-amber-700">Atenção: re-planear substitui as salas atuais de todas as aulas; as que não encontrarem sala compatível ficam sem sala.</p>}
      {message && <p className="text-sm text-slate-700">{message}</p>}

      {result && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
            <Stat label="Aulas analisadas" value={result.total} />
            <Stat label="Com sala sugerida" value={result.placed} tone="text-emerald-700" />
            <Stat label="Sem sala compatível" value={result.unplaced} tone="text-amber-700" />
            <Stat label="Penalização" value={`${result.penaltyBefore} → ${result.penaltyAfter}`} tone={result.penaltyAfter <= result.penaltyBefore ? 'text-emerald-700' : 'text-rose-600'} />
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="px-3 py-2">Aula</th><th className="px-3 py-2">Quando</th><th className="px-3 py-2">Inscritos</th>
                  <th className="px-3 py-2">Pedido</th><th className="px-3 py-2">Atual</th><th className="px-3 py-2">Sugerida</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.rows.map((r) => (
                  <tr key={r.lessonId}>
                    <td className="px-3 py-2 font-medium text-slate-800">{r.label}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.when}</td>
                    <td className="px-3 py-2">{r.enrolled}</td>
                    <td className="px-3 py-2 text-slate-500">{r.requested ?? '—'}</td>
                    <td className="px-3 py-2">{r.current ?? '—'}</td>
                    <td className="px-3 py-2">
                      {r.suggested ? <span className="font-semibold text-emerald-700">{r.suggested} ({r.capacity} lugares)</span> : <span className="text-amber-700">{r.reason}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.total > result.rows.length && <p className="text-xs text-slate-500">A mostrar as primeiras {result.rows.length} de {result.total} aulas.</p>}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone = 'text-slate-900' }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="p-3 bg-slate-50 rounded border border-slate-100">
      <div className={`text-lg font-bold ${tone}`}>{value}</div>
      <div className="text-slate-500 mt-1 uppercase font-medium">{label}</div>
    </div>
  );
}
