'use server';

import { adsService } from '@/infrastructure/composition';
import { validateAcademicCalendar } from '@/domain/scheduling';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

export async function changeAction(form: FormData) {
  const scheduleId = String(form.get('schedule') ?? '');
  const lessonId = String(form.get('lesson') ?? '');
  const kind = String(form.get('kind') ?? '');
  const destination = kind === 'Sala' ? '/alocacao' : '/simulacoes';
  let id: string;

  try {
    id = await adsService.change({
      scheduleId,
      lessonId,
      kind,
      value: String(form.get('value') ?? ''),
      extra: kind === 'Desdobramento'
        ? JSON.stringify({
            day: String(form.get('day') ?? ''),
            time: String(form.get('time') ?? ''),
            same: form.get('splitMode') === 'same'
          })
        : String(form.get('extra') ?? '')
    });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error && !error.message.includes('Invalid') && error.message.length < 180
      ? error.message
      : 'A alteração não pôde ser concluída. Consulte o terminal.';
    redirect(destination + '?' + new URLSearchParams({ schedule: scheduleId, lesson: lessonId, error: message }));
  }

  redirect(destination + '?schedule=' + id);
}

export async function ruleAction(form: FormData) {
  const minutesValue = form.get('minutes');
  await adsService.updateRule({
    id: String(form.get('id') ?? ''),
    active: form.get('active') === 'on',
    severity: String(form.get('severity') ?? ''),
    minutes: minutesValue === null ? undefined : Number(minutesValue)
  });
  revalidatePath('/horarios');
}

export async function generateAction(
  _state: { error: string } | null,
  form: FormData
): Promise<{ error: string } | null> {
  const scheduleId = String(form.get('schedule') ?? '');
  let id: string;

  try {
    const calendar = readCalendar(form);
    id = await adsService.change({
      scheduleId,
      lessonId: '',
      kind: 'Geração',
      value: calendar.start1.slice(0, 4),
      extra: String(form.get('mode') ?? ''),
      name: String(form.get('name') ?? ''),
      targetCalendar: calendar
    });
  } catch (error) {
    console.error(error);
    return {
      error: error instanceof Error && !error.message.includes('Invalid') && error.message.length < 220
        ? error.message
        : 'Não foi possível gerar a proposta. Consulte o terminal.'
    };
  }

  revalidatePath('/', 'layout');
  redirect('/horarios?schedule=' + id);
}

export async function configureCalendarAction(
  _state: { error: string } | null,
  form: FormData
): Promise<{ error: string } | null> {
  const scheduleId = String(form.get('schedule') ?? '');

  try {
    await adsService.configureCalendar(scheduleId, readCalendar(form));
  } catch (error) {
    console.error(error);
    return {
      error: error instanceof Error && !error.message.includes('Invalid') && error.message.length < 220
        ? error.message
        : 'Não foi possível definir o calendário.'
    };
  }

  revalidatePath('/', 'layout');
  redirect('/horarios?' + new URLSearchParams({ schedule: scheduleId }));
}

export async function importAction(
  _state: { error: string } | null,
  form: FormData
): Promise<{ error: string } | null> {
  let id: string;
  try {
    id = await adsService.importPrepared(readCalendar(form));
  } catch (error) {
    console.error(error);
    return {
      error: error instanceof Error && !error.message.includes('Invalid') && error.message.length < 220
        ? error.message
        : 'Importação não concluída.'
    };
  }

  revalidatePath('/', 'layout');
  redirect('/horarios?' + new URLSearchParams({ schedule: id }));
}

function readCalendar(form: FormData) {
  return validateAcademicCalendar({
    start1: String(form.get('start1') ?? ''),
    end1: String(form.get('end1') ?? ''),
    start2: String(form.get('start2') ?? ''),
    end2: String(form.get('end2') ?? ''),
    breaks: JSON.parse(String(form.get('breaks') ?? '[]'))
  });
}
