'use client';
import { useEffect, useId, useState } from 'react';
import type { AcademicBreak, AcademicCalendar } from '@/domain/scheduling';
const empty: AcademicCalendar = { start1: '', end1: '', start2: '', end2: '', breaks: [] };
function TargetInput({ schedule, scope, value, change }: {
    schedule: string;
    scope: 'course' | 'uc';
    value: string;
    change: (s: string) => void;
}) {
    const id = useId();
    const [options, setOptions] = useState<string[]>([]);
    useEffect(() => {
        const abort = new AbortController();
        if (value.trim().length < 2)
            return () => abort.abort();
        const timer = setTimeout(() => {
            fetch('/api/calendar-targets?' + new URLSearchParams({ schedule, scope, q: value }), { signal: abort.signal }).then(r => r.ok ? r.json() : []).then(setOptions).catch(() => { });
        }, 250);
        return () => {
            clearTimeout(timer);
            abort.abort();
        };
    }, [schedule, scope, value]);
    return <label>
        {scope === 'course' ? 'Código do curso' : 'Nome da UC'}
        <input required list={id} value={value} onChange={e => {
            setOptions([]);
            change(e.target.value);
        }} autoComplete="off" placeholder={scope === 'course' ? 'Ex.: LEI' : 'Pesquisar UC'} />
        <datalist id={id}>
            {options.map(o => <option key={o} value={o} />)}
        </datalist>
    </label>;
}
export function CalendarFields({ schedule, initial }: {
    schedule: string;
    initial?: AcademicCalendar | null;
}) {
    const [calendar, setCalendar] = useState<AcademicCalendar>(initial ?? empty);
    const [rowIds, setRowIds] = useState<number[]>(() => (initial?.breaks ?? []).map((_, i) => i));
    const [nextId, setNextId] = useState(initial?.breaks.length ?? 0);
    const setDate = (key: 'start1' | 'end1' | 'start2' | 'end2', value: string) => setCalendar(c => ({ ...c, [key]: value }));
    const update = (i: number, patch: Partial<AcademicBreak>) => setCalendar(c => ({ ...c, breaks: c.breaks.map((b, j) => j === i ? { ...b, ...patch } : b) }));
    const remove = (i: number) => {
        setCalendar(c => ({ ...c, breaks: c.breaks.filter((_, j) => j !== i) }));
        setRowIds(ids => ids.filter((_, j) => i !== j));
    };
    const add = () => {
        setCalendar(c => ({ ...c, breaks: [...c.breaks, { start: '', end: '', scope: 'all', target: '' }] }));
        setRowIds(ids => [...ids, nextId]);
        setNextId(n => n + 1);
    };
    const valid = !!calendar.start1 && !!calendar.end1 && !!calendar.start2 && !!calendar.end2 && calendar.start1 <= calendar.end1 && calendar.end1 < calendar.start2 && calendar.start2 <= calendar.end2;
    return <>
        <fieldset className="calendar-fieldset">
            <legend>Calendário académico {calendar.start1 && `· ${calendar.start1.slice(0, 4)}/${Number(calendar.start1.slice(0, 4)) + 1}`}</legend>
            <div className="calendar-semesters">
                <div>
                    <h3>1.º semestre</h3>
                    <label>Início do ano letivo<input type="date" name="start1" required value={calendar.start1} onChange={e => setDate('start1', e.target.value)} /></label>
                    <label>Fim do 1.º semestre<input type="date" name="end1" required min={calendar.start1 || undefined} value={calendar.end1} onChange={e => setDate('end1', e.target.value)} /></label>
                </div>
                <div>
                    <h3>2.º semestre</h3>
                    <label>Início do 2.º semestre<input type="date" name="start2" required value={calendar.start2} onChange={e => setDate('start2', e.target.value)} /></label>
                    <label>Fim do ano letivo<input type="date" name="end2" required min={calendar.start2 || undefined} value={calendar.end2} onChange={e => setDate('end2', e.target.value)} /></label>
                </div>
            </div>
            {calendar.start1 && calendar.end1 && calendar.start2 && calendar.end2 && !valid && <small className="bad" role="alert">As datas dos semestres não são compatíveis.</small>}
        </fieldset>
        <fieldset className="calendar-fieldset">
            <legend>Interrupções letivas</legend>
            {calendar.breaks.map((b, i) => <div className="calendar-break" key={rowIds[i]}>
                <div className="pagehead">
                    <strong>Interrupção {i + 1}</strong>
                    <button type="button" className="secondary" onClick={() => remove(i)} aria-label={'Remover interrupção ' + (i + 1)}>Remover</button>
                </div>
                <div className="calendar-semesters">
                    <label>Início<input type="date" required min={calendar.start1 || undefined} max={calendar.end2 || undefined} value={b.start} onChange={e => update(i, { start: e.target.value })} /></label>
                    <label>Fim<input type="date" required min={b.start || calendar.start1 || undefined} max={calendar.end2 || undefined} value={b.end} onChange={e => update(i, { end: e.target.value })} /></label>
                </div>
                <label>Aplicar a<select value={b.scope} onChange={e => update(i, { scope: e.target.value as AcademicBreak['scope'], target: '' })}>
                    <option value="all">Todas as UCs</option>
                    <option value="course">Curso específico</option>
                    <option value="uc">UC específica</option>
                </select></label>
                {b.scope !== 'all' && <TargetInput schedule={schedule} scope={b.scope} value={b.target} change={target => update(i, { target })} />}
            </div>)}
            <button type="button" className="secondary" onClick={add}>+ Adicionar interrupção</button>
            {calendar.breaks.some(b => b.scope !== 'all') && <small>As interrupções específicas substituem as gerais no âmbito selecionado.</small>}
        </fieldset>
        <input type="hidden" name="breaks" value={JSON.stringify(calendar.breaks)} />
    </>;
}
