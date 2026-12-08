'use client';

import { useState, useTransition } from 'react';
import { updateRuleAction } from '@/app/actions';

interface RuleEditorProps {
  ruleId: string;
  ruleCode: string;
  isActive: boolean;
  parameters: string | null;
}

type RuleParameters = Record<string, unknown>;

const parseParameters = (raw: string | null): RuleParameters => {
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as RuleParameters : {};
  } catch {
    return {};
  }
};

const timeFromMinutes = (value: unknown, fallback: number) => {
  const minutes = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

const minutesFromTime = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};

const WEEKDAYS = [
  { value: 1, label: 'Segunda' }, { value: 2, label: 'Terça' }, { value: 3, label: 'Quarta' },
  { value: 4, label: 'Quinta' }, { value: 5, label: 'Sexta' }, { value: 6, label: 'Sábado' },
  { value: 7, label: 'Domingo' },
];

export function RuleEditor(props: RuleEditorProps) {
  const [pending, start] = useTransition();
  const [isActive, setIsActive] = useState(props.isActive);
  const [parameters, setParameters] = useState<RuleParameters>(() => parseParameters(props.parameters));
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const setNumber = (key: string, value: string, multiplier = 1) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    setParameters((current) => ({ ...current, [key]: Math.round(parsed * multiplier) }));
  };

  const toggleDay = (day: number) => {
    const current = Array.isArray(parameters.allowedWeekdays)
      ? parameters.allowedWeekdays.filter((value): value is number => typeof value === 'number')
      : [1, 2, 3, 4, 5, 6];
    const next = current.includes(day) ? current.filter((value) => value !== day) : [...current, day];
    setParameters((value) => ({ ...value, allowedWeekdays: next.sort((a, b) => a - b) }));
  };

  const save = () =>
    start(async () => {
      setMessage(null);
      try {
        const result = await updateRuleAction(props.ruleId, {
          isActive,
          parameters: JSON.stringify(parameters),
        });
        setMessage('error' in result
          ? { text: result.error, ok: false }
          : { text: 'Alterações guardadas. O horário foi novamente verificado.', ok: true });
      } catch {
        setMessage({ text: 'Não foi possível guardar as alterações. Tente novamente.', ok: false });
      }
    });

  const selectedDays = Array.isArray(parameters.allowedWeekdays)
    ? parameters.allowedWeekdays.filter((value): value is number => typeof value === 'number')
    : [1, 2, 3, 4, 5, 6];

  return (
    <details className="mt-4 border-t border-slate-100 pt-3 group">
      <summary className="w-fit cursor-pointer list-none rounded-md px-2 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500">
        <span className="group-open:hidden">Configurar regra</span>
        <span className="hidden group-open:inline">Fechar configurações</span>
      </summary>
      <div className="pt-3 space-y-4">
        <label className="rule-toggle">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            aria-label="Aplicar esta regra"
          />
          <span className="rule-toggle-track" aria-hidden="true" />
          <span className="rule-toggle-copy"><strong>Aplicar esta regra</strong><small>{isActive ? 'A regra é considerada na verificação do horário.' : 'A regra fica temporariamente fora da verificação.'}</small></span>
        </label>

        {props.ruleCode === 'MAX_3H_CONSECUTIVAS' && (
          <div className="space-y-2">
            <p className="text-xs leading-5 text-slate-500">Defina a duração máxima e a pausa que pode existir entre aulas para continuarem a ser consideradas seguidas.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-slate-700">Duração máxima seguida</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number" min="0.5" max="10" step="0.5"
                    value={Number(parameters.maxDurationMinutes ?? 180) / 60}
                    onChange={(event) => setNumber('maxDurationMinutes', event.target.value, 60)}
                    className="w-24 rounded-md border border-slate-300 px-2 py-1.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                  <span className="text-slate-500">horas</span>
                </div>
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-slate-700">Pausa máxima entre aulas</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number" min="0" max="120" step="5"
                    value={Number(parameters.maxGapMinutes ?? 0)}
                    onChange={(event) => setNumber('maxGapMinutes', event.target.value)}
                    className="w-24 rounded-md border border-slate-300 px-2 py-1.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                  <span className="text-slate-500">minutos</span>
                </div>
              </label>
            </div>
          </div>
        )}

        {props.ruleCode === 'SCHEDULE_WINDOW' && (
          <div className="space-y-3">
            <p className="text-xs leading-5 text-slate-500">Escolha os dias e o período em que as aulas podem decorrer.</p>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-700">Dias permitidos</legend>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day) => (
                  <label key={day.value} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={selectedDays.includes(day.value)}
                      onChange={() => toggleDay(day.value)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    {day.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-slate-700">Hora mais cedo para começar</span>
                <input
                  type="time"
                  value={timeFromMinutes(parameters.minStartMinutes, 480)}
                  onChange={(event) => setParameters((current) => ({ ...current, minStartMinutes: minutesFromTime(event.target.value) }))}
                  className="block rounded-md border border-slate-300 px-2 py-1.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-slate-700">Hora limite para terminar</span>
                <input
                  type="time"
                  value={timeFromMinutes(parameters.maxEndMinutes, 1380)}
                  onChange={(event) => setParameters((current) => ({ ...current, maxEndMinutes: minutesFromTime(event.target.value) }))}
                  className="block rounded-md border border-slate-300 px-2 py-1.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>
            </div>
          </div>
        )}

        {props.ruleCode === 'ROOM_CAPACITY' && (
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-700">Margem adicional de lugares</span>
            <span className="block text-xs leading-5 text-slate-500">Por exemplo, 5% permite que o número de inscritos ultrapasse ligeiramente a capacidade indicada.</span>
            <div className="flex items-center gap-2">
              <input
                type="number" min="0" max="50" step="1"
                value={Number(parameters.tolerancePercent ?? 0)}
                onChange={(event) => setNumber('tolerancePercent', event.target.value)}
                className="w-24 rounded-md border border-slate-300 px-2 py-1.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              <span className="text-slate-500">%</span>
            </div>
          </label>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={save}
            disabled={pending}
            className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? 'A guardar…' : 'Guardar alterações'}
          </button>
          {message && (
            <span role="status" aria-live="polite" className={`text-sm ${message.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
              {message.text}
            </span>
          )}
        </div>
      </div>
    </details>
  );
}
