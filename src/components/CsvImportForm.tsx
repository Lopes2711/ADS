'use client';

import { useActionState, useState, useTransition } from 'react';
import { importCsvAction, importSampleDataAction } from '@/app/actions';
import type { ImportSummary } from '@/lib/importer/persist';

export function CsvImportForm() {
  const [uploaded, formAction, uploading] = useActionState(importCsvAction, null);
  const [sample, setSample] = useState<{ summary?: ImportSummary; error?: string } | null>(null);
  const [loadingSample, startSample] = useTransition();
  const pending = uploading || loadingSample;
  const state = sample ?? uploaded;

  const importSample = () =>
    startSample(async () => {
      setSample(await importSampleDataAction());
    });

  return (
    <form action={formAction} className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3 text-sm">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">Horário (HorarioDeExemplo.csv)</span>
          <input type="file" name="horario" accept=".csv" required className="block w-full text-xs" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">Catálogo de salas (ClassroomsCatalog.csv)</span>
          <input type="file" name="salas" accept=".csv" required className="block w-full text-xs" />
        </label>
      </div>
      <button
        type="submit"
        disabled={pending}
        onClick={() => setSample(null)}
        className="text-xs bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-medium px-3 py-1.5 rounded transition cursor-pointer"
      >
        {pending ? 'A importar… (pode demorar alguns segundos)' : '📥 Importar CSV (substitui os dados atuais)'}
      </button>

      <div className="pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={importSample}
          disabled={pending}
          className="text-xs bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white font-medium px-3 py-1.5 rounded transition cursor-pointer"
        >
          📁 Importar os ficheiros de exemplo da pasta data/
        </button>
      </div>

      {state?.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state?.summary && (
        <div className="text-xs bg-emerald-50 border border-emerald-200 rounded p-3 space-y-1">
          <p className="font-medium text-emerald-800">Importação concluída.</p>
          <p>
            {state.summary.counts.lessons} aulas, {state.summary.counts.shifts} turnos, {state.summary.counts.courses} UCs,{' '}
            {state.summary.counts.rooms} salas, {state.summary.counts.features} características.
          </p>
          <p>
            Violações: {state.summary.violations} ({state.summary.errors} erros, {state.summary.warnings} avisos) · penalização{' '}
            {state.summary.penalty}.
          </p>
          <p className="text-slate-500">
            Linhas ignoradas: {state.summary.stats.skippedNoDate} sem data, {state.summary.stats.skippedDuplicates} duplicadas.
            {state.summary.stats.roomsOnlyInSchedule.length > 0 &&
              ` Salas fora do catálogo: ${state.summary.stats.roomsOnlyInSchedule.join(', ')}.`}
          </p>
        </div>
      )}
    </form>
  );
}
