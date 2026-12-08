import test from 'node:test';
import assert from 'node:assert/strict';
import { importPrepared } from '../src/infrastructure/persistence/prisma/import-prepared.mjs';

const calendar = { start1: '2022-09-01', end1: '2023-01-31', start2: '2023-02-01', end2: '2023-06-30', breaks: [] };
const data = {
    features: [{ id: 'f', name: 'Projetor' }],
    rooms: [{ id: 'r', name: 'Sala', capacity: 30, type: 'Catálogo', featureNames: ['Projetor'] }],
    courses: [{ id: 'c', name: 'Gestão', acronym: 'G' }],
    shifts: [{ id: 's', name: 'TP01', courseId: 'c', enrolledStudents: 20 }],
    lessons: ['2023-01-31', '2023-02-01'].map((day, i) => ({
        id: `l${i}`, date: `${day}T00:00:00Z`, startTime: `${day}T09:00:00Z`, endTime: `${day}T10:30:00Z`, shiftId: 's', roomId: 'r'
    }))
};

function fakeDatabase(hasCatalogue = false, hasSchedule = false) {
    const records = new Map();
    if (hasCatalogue) for (const [table, rows] of Object.entries({ roomFeature: data.features, room: data.rooms, course: data.courses, shift: data.shifts })) {
        for (const row of rows) records.set(`${table}:${row.id}`, row);
    }
    let schedule = hasSchedule ? { id: 'existing' } : null;
    const lessons = [];
    const table = name => ({ upsert: async ({ where, create }) => {
        const key = `${name}:${where.id ?? where.code}`;
        if (!records.has(key)) records.set(key, create);
        return records.get(key);
    }});
    const tx = {
        roomFeature: table('roomFeature'), room: table('room'), course: table('course'), shift: table('shift'),
        schedule: { count: async () => Number(!!schedule), create: async ({ data }) => schedule = { id: 'first', ...data } },
        lesson: { count: async () => lessons.length, createMany: async ({ data }) => lessons.push(...data) },
        rule: { ...table('rule'), deleteMany: async () => {} }, violation: { deleteMany: async () => {} }
    };
    return { client: { $transaction: fn => fn(tx) }, records, lessons, get schedule() { return schedule; } };
}

for (const hasCatalogue of [false, true]) test(`primeira importação: ${hasCatalogue ? 'catálogo preexistente' : 'base vazia'}`, async () => {
    const db = fakeDatabase(hasCatalogue);
    const result = await importPrepared(db.client, data, calendar);
    assert.equal(result.id, 'first');
    assert.equal(result.count, 2);
    assert.deepEqual(JSON.parse(db.schedule.calendarJson), calendar);
    assert.deepEqual(db.lessons.map(l => l.firstSemester), [1, 0]);
    assert.ok(db.lessons.every(l => l.scheduleId === 'first'));
    assert.equal([...db.records.keys()].filter(k => k.startsWith('room:')).length, 1);
    await assert.rejects(importPrepared(db.client, data, calendar), /já contém horários/);
    assert.equal(db.lessons.length, 2);
});

test('primeira importação: horário vazio preexistente não bloqueia a criação', async () => {
    const db = fakeDatabase(true, true);
    const result = await importPrepared(db.client, data, calendar);
    assert.equal(result.count, 2);
    assert.deepEqual(db.lessons.map(l => l.firstSemester), [1, 0]);
});

test('importação: calendário inválido não cria horário nem catálogo', async () => {
    const db = fakeDatabase();
    await assert.rejects(importPrepared(db.client, data, { ...calendar, end1: '' }));
    assert.equal(db.schedule, null);
    assert.equal(db.records.size, 0);
});
