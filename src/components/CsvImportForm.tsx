'use client';

import { useActionState, useState, useTransition } from 'react';
import Link from 'next/link';
import { importCsvAction, importSampleDataAction } from '@/app/actions';
import type { ImportSummary } from '@/lib/importer/persist';

export function CsvImportForm({ hasExistingData = false }: { hasExistingData?: boolean }) {
  const [uploaded, formAction, uploading] = useActionState(importCsvAction, null);
  const [sample, setSample] = useState<{ summary?: ImportSummary; error?: string } | null>(null);
  const [loadingSample, startSample] = useTransition();
  const pending = uploading || loadingSample;
  const state = sample ?? uploaded;

  const importSample = () => {
    if (hasExistingData && !window.confirm('A importação de exemplo vai substituir o horário atual e eliminar as versões alternativas guardadas. Pretende continuar?')) return;
    startSample(async () => {
      setSample(await importSampleDataAction());
    });
  };

  return (
    <div className="space-y-4">
      <form
        action={formAction}
        className="space-y-4"
        onChange={() => setSample(null)}
        onSubmit={(event) => {
          if (hasExistingData && !window.confirm('A importação vai substituir os dados atuais e eliminar as versões alternativas guardadas. Pretende continuar?')) event.preventDefault();
          else setSample(null);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-800">Ficheiro de horários</span>
            <input type="file" name="horario" accept=".csv" required className="block w-full rounded-md border border-slate-200 bg-slate-50 p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700" />
            <span className="text-xs text-slate-500">Formato CSV</span>
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-800">Catálogo de salas</span>
            <input type="file" name="salas" accept=".csv" required className="block w-full rounded-md border border-slate-200 bg-slate-50 p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700" />
            <span className="text-xs text-slate-500">Formato CSV</span>
          </label>
        </div>
        <button
          type="submit"
          disabled={pending}
          onClick={() => setSample(null)}
          className="rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {uploading ? 'A importar ficheiros…' : 'Importar ficheiros selecionados'}
        </button>
      </form>

      <div className="flex flex-col items-start gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-800">Ainda não tem os ficheiros?</p>
          <p className="text-xs text-slate-500">Pode experimentar com os dados de exemplo incluídos no projeto.</p>
        </div>
        <button
          type="button"
          onClick={importSample}
          disabled={pending}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loadingSample ? 'A carregar dados…' : 'Usar dados de exemplo'}
        </button>
      </div>

      {state?.error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>}
      {state?.summary && (
        <div role="status" aria-live="polite" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 space-y-2">
          <p className="font-semibold text-emerald-900">Importação concluída</p>
          <p className="text-sm leading-6 text-emerald-900">
            Foram carregadas {state.summary.counts.lessons.toLocaleString('pt-PT')} aulas, {state.summary.counts.shifts.toLocaleString('pt-PT')} turnos, {state.summary.counts.courses.toLocaleString('pt-PT')} unidades curriculares e {state.summary.counts.rooms.toLocaleString('pt-PT')} salas.
          </p>
          <p className="text-sm text-emerald-900">
            Verificação concluída: {state.summary.errors.toLocaleString('pt-PT')} problemas a corrigir e {state.summary.warnings.toLocaleString('pt-PT')} pontos a rever.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href="/horarios" className="text-sm font-semibold text-emerald-800 underline underline-offset-2">Consultar horários</Link>
            <Link href="/regras" className="text-sm font-semibold text-emerald-800 underline underline-offset-2">Ver alertas</Link>
          </div>
          {(state.summary.stats.skippedNoDate > 0 || state.summary.stats.skippedDuplicates > 0 || state.summary.stats.roomsOnlyInSchedule.length > 0) && (
            <details className="pt-1 text-sm text-emerald-900">
              <summary className="cursor-pointer font-medium">Ver notas da importação</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                {state.summary.stats.skippedNoDate > 0 && <li>{state.summary.stats.skippedNoDate} linhas sem data não foram importadas.</li>}
                {state.summary.stats.skippedDuplicates > 0 && <li>{state.summary.stats.skippedDuplicates} linhas duplicadas foram ignoradas.</li>}
                {state.summary.stats.roomsOnlyInSchedule.length > 0 && <li>Salas que surgem no horário mas não no catálogo: {state.summary.stats.roomsOnlyInSchedule.join(', ')}.</li>}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
