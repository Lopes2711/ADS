'use client';
import { useActionState, useState } from 'react';


import { useFormStatus } from 'react-dom';
import { generateAction, changeAction, configureCalendarAction, importAction } from '@/app/actions';
import { CalendarFields } from '@/components/AcademicCalendar';
import type { AcademicCalendar } from '@/domain/scheduling';
export function PendingButton({ children, disabled = false }: {
    children: React.ReactNode;
    disabled?: boolean;
}) {
    const { pending } = useFormStatus();
    return <button disabled={pending || disabled} aria-busy={pending}>
        {pending ? 'A processar…' : children}
    </button>;
}
function CalendarError({ state }: {
    state: {
        error: string;
    } | null;
}) {
    return state?.error ? <p role="alert" className="notice bad">
        {state.error}
    </p> : null;
}
export function GenerateForm({ schedule }: {
    schedule: string;
}) {
    const [state, action] = useActionState(generateAction, null);
    const [name, setName] = useState(''), [mode, setMode] = useState('time');
    const [year, setYear] = useState('');
    const initial = year ? {
        start1: `${year}-09-01`,
        end1: `${Number(year) + 1}-01-31`,
        start2: `${Number(year) + 1}-02-01`,
        end2: `${Number(year) + 1}-06-30`,
        breaks: []
    } : undefined;
    const lastYear = Math.max(2052, new Date().getFullYear() + 10);
    const years = Array.from({ length: lastYear - 2022 + 1 }, (_, i) => 2022 + i);
    return <section className="panel">
        <h2>Novo horário</h2>
        <form action={action} className="stack calendar-form">
            <input type="hidden" name="schedule" value={schedule} />
            <label>Nome<input name="name" required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Horário de Engenharia Informática" /></label>
            <label>Ano letivo<select value={year} onChange={e => setYear(e.target.value)}>
                <option value="">Definir datas manualmente</option>
                {years.map(y => <option key={y} value={y}>{y}/{y + 1}</option>)}
            </select></label>
            <CalendarFields key={schedule + year} schedule={schedule} initial={initial} />
            <label>Modo<select name="mode" value={mode} onChange={e => setMode(e.target.value)}>
                <option value="time">Gerar horas e salas</option>
                <option value="rooms">Manter os blocos de referência e gerar salas</option>
            </select></label>
            <CalendarError state={state} />
            <PendingButton>Gerar e guardar horário completo</PendingButton>
        </form>
    </section>;
}
export function ConfigureCalendarForm({ schedule, initial }: {
    schedule: string;
    initial?: AcademicCalendar;
}) {
    const [state, action] = useActionState(configureCalendarAction, null);
    return <form action={action} className="stack calendar-form">
        <input type="hidden" name="schedule" value={schedule} />
        <CalendarFields key={schedule} schedule={schedule} initial={initial} />
        <CalendarError state={state} />
        <PendingButton>Guardar calendário</PendingButton>
    </form>;
}
export function ImportCalendarForm() {
    const [state, action] = useActionState(importAction, null);
    return <form action={action} className="stack calendar-form">
        <CalendarFields schedule="" />
        <CalendarError state={state} />
        <PendingButton>Importar dados</PendingButton>
    </form>;
}
export function SplitForm({ schedule, lesson, students, day, time }: {
    schedule: string;
    lesson: string;
    students: number;
    day: string;
    time: string;
}) {
    const [mode, setMode] = useState('same');
    const [first, setFirst] = useState(String(Math.max(1, Math.floor(students / 2))));
    return <form action={changeAction} className="stack">
        <input type="hidden" name="schedule" value={schedule} />
        <input type="hidden" name="lesson" value={lesson} />
        <input type="hidden" name="kind" value="Desdobramento" />
        <label>Inscritos no grupo A<input type="number" name="value" min="1" max={students - 1} value={first} onChange={e => setFirst(e.target.value)} required /></label>
        <small>Grupo B: {Math.max(0, students - Number(first))} inscritos</small>
        <label>Grupo B<select name="splitMode" value={mode} onChange={e => setMode(e.target.value)}>
            <option value="same">Mesmo dia e hora</option>
            <option value="other">Outro dia ou hora</option>
        </select></label>
        {mode === 'other' && <>
            <label>Data<input type="date" name="day" defaultValue={day} required /></label>
            <label>Hora de início<input type="time" min="08:00" max="22:00" step="1800" name="time" defaultValue={time} required /></label>
        </>}
        <PendingButton disabled={students < 2}>Desdobrar aula</PendingButton>
    </form>;
}
