// Optional comparison with Google Calendar; no network request during ordinary navigation.
import { nationalAndLisbonHolidays } from '../src/lib/domain.ts';
const year = Number(process.argv[2] ?? new Date().getFullYear());
if (!Number.isInteger(year) || year < 1900 || year > 2199)
    throw Error('Ano inválido');
const url = 'https://calendar.google.com/calendar/ical/pt.portuguese%23holiday%40group.v.calendar.google.com/public/basic.ics';
try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok)
        throw Error(`HTTP ${response.status}`);
    const ics = (await response.text()).replace(/\r?\n[ \t]/g, '');
    if (!ics.includes('BEGIN:VCALENDAR'))
        throw Error('Resposta não é um calendário ICS');
    const events = [...ics.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)].flatMap(([, body]) => {
        const day = body.match(/^DTSTART(?:;[^:\r\n]*)?:(\d{8})\r?$/m)?.[1];
        const name = body.match(/^SUMMARY(?:;[^:\r\n]*)?:(.*)$/m)?.[1];
        return day && name && day.startsWith(String(year)) ? [{ day: `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`, name: name.trim() }] : [];
    });
    if (!events.length)
        throw Error('O calendário não contém eventos para este ano');
    for (const [date, name] of [...nationalAndLisbonHolidays(year)].sort(([a], [b]) => a.localeCompare(b)))
        console.log(`${date} ${name} | ${events.filter(e => e.day === date).map(e => e.name).join('; ') || 'não consta no Google (regra local mantida)'}`);
    console.log('Efemérides e feriados regionais fora de Lisboa não alteram as restrições locais.');
}
catch (e) {
    console.error('Não foi possível consultar o Google Calendar:', e.message);
    process.exitCode = 1;
}
