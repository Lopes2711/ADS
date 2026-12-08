// Integration test using a disposable SQLite database, never prisma/dev.db.
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { importPrepared } from '../src/infrastructure/persistence/prisma/import-prepared.mjs';

const prisma = fileURLToPath(new URL('../node_modules/prisma/build/index.js', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'ads-first-install-'));
let client;
try {
    const schema = join(dir, 'schema.prisma');
    copyFileSync(new URL('../prisma/schema.prisma', import.meta.url), schema);
    execFileSync(process.execPath, [prisma, 'db', 'push', '--schema', schema, '--skip-generate'], { stdio: 'inherit' });
    const url = `file:${join(dir, 'dev.db').replaceAll('\\', '/')}`;
    client = new PrismaClient({ datasources: { db: { url } } });
    assert.equal(await client.schedule.count(), 0);
    assert.equal(await client.lesson.count(), 0);
    const data = JSON.parse(readFileSync(new URL('../data/prepared.json', import.meta.url), 'utf8'));
    const calendar = JSON.parse(readFileSync(new URL('../tests/source-calendar.example.json', import.meta.url), 'utf8'));
    // Simulate a database with an existing catalogue but no schedules.
    await client.roomFeature.create({ data: data.features[0] });
    const empty = await client.schedule.create({ data: { name: 'Horário vazio' } });
    const imported = await importPrepared(client, data, calendar);
    assert.equal(imported.count, data.lessons.length);
    assert.equal(await client.schedule.count({ where: { lessons: { some: {} } } }), 1);
    assert.equal(await client.lesson.count({ where: { scheduleId: empty.id } }), 0);
    assert.equal(await client.lesson.count({ where: { scheduleId: imported.id } }), data.lessons.length);
    const expectedFirst = data.lessons.filter(l => l.date.slice(0, 10) <= calendar.end1).length;
    assert.equal(await client.lesson.count({ where: { firstSemester: 1 } }), expectedFirst);
    assert.equal(await client.lesson.count({ where: { firstSemester: 0 } }), data.lessons.length - expectedFirst);
    const schedule = await client.schedule.findUniqueOrThrow({ where: { id: imported.id } });
    assert.deepEqual(JSON.parse(schedule.calendarJson), calendar);
    await assert.rejects(importPrepared(client, data, calendar), /já contém horários/);
    assert.equal(await client.lesson.count(), data.lessons.length);
    assert.deepEqual(await client.$queryRawUnsafe('PRAGMA foreign_key_check'), []);
    console.log(`Primeira instalação: ${imported.count} aulas, calendário e semestres guardados; reimportação bloqueada.`);
} finally {
    await client?.$disconnect();
    rmSync(dir, { recursive: true, force: true });
}
