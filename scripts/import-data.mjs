import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { importPrepared } from '../src/infrastructure/persistence/prisma/import-prepared.mjs';
const p = new PrismaClient();
const data = JSON.parse(readFileSync(new URL('../data/prepared.json', import.meta.url), 'utf8'));
try {
    if (await p.lesson.count())
        throw Error('A base já contém horários com aulas. Configure o calendário em Dados; não reimporte.');
    const arg = process.argv.indexOf('--calendar');
    let calendar;
    if (arg >= 0) {
        if (!process.argv[arg + 1])
            throw Error('Indique o caminho do ficheiro JSON após --calendar.');
        calendar = JSON.parse(readFileSync(process.argv[arg + 1], 'utf8'));
    }
    else if (process.env.ADS_IMPORT_CALENDAR)
        calendar = JSON.parse(process.env.ADS_IMPORT_CALENDAR);
    else if (stdin.isTTY) {
        const r = createInterface({ input: stdin, output: stdout });
        try {
            const dates = data.lessons.map(l => l.date.slice(0, 10)).sort();
            console.log(`Datas das aulas: ${dates[0]} a ${dates.at(-1)}. Indique o calendário real (AAAA-MM-DD).`);
            calendar = {
                start1: await r.question('Início do 1.º semestre: '),
                end1: await r.question('Fim do 1.º semestre: '),
                start2: await r.question('Início do 2.º semestre: '),
                end2: await r.question('Fim do 2.º semestre / ano letivo: '),
                breaks: []
            };
        }
        finally {
            r.close();
        }
    }
    else
        throw Error('Indique --calendar caminho.json ou ADS_IMPORT_CALENDAR. Para configurar na interface, execute npm run setup:db e npm run dev.');
    const result = await importPrepared(p, data, calendar);
    console.log('Importação concluída:', result.count, 'aulas.');
}
finally {
    await p.$disconnect();
}
