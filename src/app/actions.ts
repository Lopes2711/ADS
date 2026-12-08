'use server';
import { prisma } from '@/lib/prisma';
import { change, snapshot } from '@/lib/project';
import { validateAcademicCalendar, validateBreakTargets, classifySemesters, obsoleteRule } from '@/lib/domain';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { importPrepared } from '../../scripts/import-prepared.mjs';
export async function changeAction(f: FormData) {
    const schedule = String(f.get('schedule') ?? ''), lesson = String(f.get('lesson') ?? '');
    let id: string;
    try {
        id = await change(schedule, lesson, String(f.get('kind')), String(f.get('value')), String(f.get('kind')) === 'Desdobramento' ? JSON.stringify({ day: String(f.get('day') ?? ''), time: String(f.get('time') ?? ''), same: f.get('splitMode') === 'same' }) : String(f.get('extra') ?? ''));
    }
    catch (e) {
        console.error(e);
        const message = e instanceof Error && !e.message.includes('Invalid `') && e.message.length < 180 ? e.message : 'A alteração não pôde ser concluída. Consulte o terminal.';
        redirect('/simulacoes?' + new URLSearchParams({ schedule, lesson, error: message }));
    }
    redirect('/simulacoes?schedule=' + id + '&impact=1');
}
export async function ruleAction(f: FormData) {
    const id = String(f.get('id'));
    const rule = await prisma.rule.findUniqueOrThrow({ where: { id } });
    const severity = String(f.get('severity'));
    if (obsoleteRule(rule.code))
        throw Error('Regra removida');
    if (!['ERRO', 'AVISO'].includes(severity))
        throw Error('Gravidade inválida');
    let parameters = rule.parameters;
    if (rule.code === 'MAX_3H_CONSECUTIVAS') {
        const n = Number(f.get('minutes'));
        if (!Number.isInteger(n) || n < 1 || n > 1440)
            throw Error('Limite inválido');
        parameters = JSON.stringify({ maxDurationMinutes: n });
    }
    await prisma.rule.update({ where: { id }, data: { isActive: f.get('active') === 'on', severity, parameters } });
    revalidatePath('/regras');
}
export async function generateAction(_state: {
    error: string;
} | null, f: FormData): Promise<{
    error: string;
} | null> {
    const schedule = String(f.get('schedule') ?? '');
    let id: string;
    try {
        const calendar = readCalendar(f);
        id = await change(schedule, '', 'Geração', calendar.start1.slice(0, 4), String(f.get('mode')), String(f.get('name') ?? ''), calendar);
    }
    catch (e) {
        console.error(e);
        return { error: e instanceof Error && !e.message.includes('Invalid `') && e.message.length < 220 ? e.message : 'Não foi possível gerar a proposta. Consulte o terminal.' };
    }
    redirect('/horarios?schedule=' + id + '&impact=1');
}
export async function configureCalendarAction(_state: {
    error: string;
} | null, f: FormData): Promise<{
    error: string;
} | null> {
    const schedule = String(f.get('schedule') ?? '');
    try {
        const calendar = readCalendar(f);
        await prisma.$transaction(async (t) => {
            const s = await t.schedule.findUniqueOrThrow({ where: { id: schedule } });
            if (s.calendarJson && s.parentId)
                throw Error('Crie outro horário para alterar o calendário de uma versão gerada.');
            const original = await snapshot(schedule, t);
            if (!original.length)
                throw Error('Horário sem aulas');
            validateBreakTargets(calendar, original);
            const classified = classifySemesters(original, calendar, true);
            for (const firstSemester of [0, 1]) {
                const ids = classified.filter(l => l.firstSemester === firstSemester).map(l => l.id);
                for (let i = 0; i < ids.length; i += 400)
                    await t.lesson.updateMany({ where: { scheduleId: schedule, id: { in: ids.slice(i, i + 400) } }, data: { firstSemester } });
            }
            await t.schedule.update({ where: { id: schedule }, data: { calendarJson: JSON.stringify(calendar) } });
        }, { timeout: 180000 });
    }
    catch (e) {
        console.error(e);
        return { error: e instanceof Error && !e.message.includes('Invalid `') && e.message.length < 220 ? e.message : 'Não foi possível definir o calendário.' };
    }
    revalidatePath('/', 'layout');
    redirect('/horarios?' + new URLSearchParams({ schedule }));
}
function readCalendar(f: FormData) {
    return validateAcademicCalendar({
        start1: String(f.get('start1') ?? ''),
        end1: String(f.get('end1') ?? ''),
        start2: String(f.get('start2') ?? ''),
        end2: String(f.get('end2') ?? ''),
        breaks: JSON.parse(String(f.get('breaks') ?? '[]'))
    });
}
export async function importAction(_state: {
    error: string;
} | null, f: FormData): Promise<{
    error: string;
} | null> {
    let id: string;
    try {
        const calendar = readCalendar(f);
        const data = JSON.parse(await readFile(join(process.cwd(), 'data', 'prepared.json'), 'utf8'));
        const result = await importPrepared(prisma, data, calendar);
        id = result.id;
    }
    catch (e) {
        console.error(e);
        return { error: e instanceof Error && !e.message.includes('Invalid `') && e.message.length < 220 ? e.message : 'Importação não concluída.' };
    }
    revalidatePath('/', 'layout');
    redirect('/horarios?' + new URLSearchParams({ schedule: id }));
}
