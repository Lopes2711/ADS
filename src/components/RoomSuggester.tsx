'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { applyRoomSuggestionsAction, suggestRoomsAction, type RoomMode, type RoomSuggestionResult } from '@/app/actions';

export function RoomSuggester() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<RoomMode>('unassigned');
  const [result, setResult] = useState<RoomSuggestionResult | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const generate = () =>
    start(async () => {
      setMessage(null);
      try {
        setResult(await suggestRoomsAction(mode));
      } catch {
        setMessage({ text: 'Não foi possível procurar salas neste momento. Tente novamente.', error: true });
      }
    });

  const apply = () => {
    const confirmation = mode === 'all'
      ? 'Esta ação pode substituir as salas atualmente atribuídas em todo o horário. Pretende continuar?'
      : 'As sugestões serão aplicadas às aulas que ainda não têm sala. Pretende continuar?';
    if (!window.confirm(confirmation)) return;
    start(async () => {
      try {
        const result = await applyRoomSuggestionsAction(mode);
        setMessage({
          text: `${result.updated} aulas ficaram com uma sala atribuída${result.cleared ? `. ${result.cleared} aulas continuam sem sala compatível.` : '.'}`,
          error: false,
        });
        setResult(null);
        router.refresh();
      } catch {
        setMessage({ text: 'Não foi possível aplicar as sugestões. Tente novamente.', error: true });
      }
    });
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-950">Encontrar as salas mais adequadas</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          São consideradas apenas salas com capacidade suficiente, características adequadas e disponibilidade no horário. Entre as opções compatíveis, a sugestão procura evitar lugares desnecessários e mudanças de sala sem benefício.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block flex-1 space-y-1.5">
          <span className="text-sm font-medium text-slate-700">Que aulas pretende organizar?</span>
          <select
            value={mode}
            onChange={(event) => { setMode(event.target.value as RoomMode); setResult(null); setMessage(null); }}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="unassigned">Apenas aulas sem sala atribuída</option>
            <option value="all">Todas as aulas</option>
          </select>
        </label>
        <button
          onClick={generate}
          disabled={pending}
          className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? 'A procurar salas…' : 'Procurar salas'}
        </button>
      </div>

      {mode === 'all' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Ao escolher todas as aulas, as salas atualmente atribuídas podem ser substituídas. As aulas sem uma opção compatível poderão ficar sem sala.
        </div>
      )}

      {message && (
        <p role="status" aria-live="polite" className={`rounded-lg p-3 text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>
          {message.text}
        </p>
      )}

      {result && (
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-slate-900">Resultado da procura</h3>
              <p className="mt-1 text-sm text-slate-600">Reveja as opções antes de as aplicar ao horário.</p>
            </div>
            <button
              onClick={apply}
              disabled={pending || result.placed === 0}
              className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? 'A aplicar…' : 'Aplicar sugestões'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label="Aulas analisadas" value={result.total} />
            <Stat label="Com sala sugerida" value={result.placed} tone="text-emerald-700" />
            <Stat label="Sem opção compatível" value={result.unplaced} tone="text-amber-700" />
          </div>
          {result.unplaced > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-5 text-amber-900">Algumas aulas não têm uma sala adequada para o turno completo. Pode existir uma alternativa através do desdobramento.</p>
              <Link href="/mudancas" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-blue-800 hover:underline">Analisar desdobramentos <span aria-hidden="true">→</span></Link>
            </div>
          )}

          {result.rows.length > 0 ? (
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-3">Aula / turno</th>
                      <th className="px-3 py-3">Data e hora</th>
                      <th className="px-3 py-3">Inscritos</th>
                      <th className="px-3 py-3">Características pedidas</th>
                      <th className="px-3 py-3">Sala atual</th>
                      <th className="px-3 py-3">Sugestão</th>
                      <th className="px-3 py-3">Próximo passo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.rows.map((row) => (
                      <tr key={row.lessonId} className="align-top">
                        <td className="px-3 py-3 font-medium text-slate-800">{row.label}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">{row.when}</td>
                        <td className="px-3 py-3 tabular-nums">{row.enrolled}</td>
                        <td className="px-3 py-3 text-slate-600">{row.requested ?? 'Sem preferência'}</td>
                        <td className="px-3 py-3 text-slate-600">{row.current ?? 'Sem sala'}</td>
                        <td className="px-3 py-3">
                          {row.suggested ? (
                            <span className="font-semibold text-emerald-700">{row.suggested} <span className="font-normal text-slate-500">· {row.capacity} lugares</span></span>
                          ) : (
                            <span className="text-sm text-amber-800">{row.reason ?? 'Não foi encontrada uma sala adequada.'}</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {!row.suggested && (
                            <Link href={`/mudancas?turno=${encodeURIComponent(row.shiftId)}`} className="whitespace-nowrap text-xs font-semibold text-blue-700 hover:underline">Ver opções para este turno →</Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.total > result.rows.length && (
                <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
                  A tabela apresenta as primeiras {result.rows.length} de {result.total} aulas. Ao aplicar, serão consideradas todas as sugestões.
                </p>
              )}
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Não existem aulas para organizar nesta opção.</p>
          )}
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, tone = 'text-slate-950' }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums ${tone}`}>{value.toLocaleString('pt-PT')}</p>
    </div>
  );
}
