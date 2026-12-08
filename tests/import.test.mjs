import test from 'node:test';
import assert from 'node:assert/strict';
import { importPrepared } from '../src/infrastructure/persistence/prisma/import-prepared.mjs';

test('importação: Dia igual ao limite vale 1; Dia posterior vale 0 e a UC mantém o turno', async () => {
    const calendar = {
        start1: '2022-09-01', end1: '2023-01-15',
        start2: '2023-02-01', end2: '2023-06-30', breaks: []
    };
    const lesson = (id, day) => ({
        id, sourceKey: id, date: `${day}T00:00:00Z`,
        startTime: `${day}T09:00:00Z`, endTime: `${day}T10:30:00Z`,
        shiftId: 'turno', roomId: null, degreeSource: 'LEI', enrolled: 30
    });
    const prepared = {
        rooms: [], features: [], courses: [{ id: 'uc', name: 'Gestão', acronym: 'G' }],
        shifts: [{ id: 'turno', name: 'TP01', courseId: 'uc', enrolledStudents: 30 }],
        lessons: [lesson('a', '2023-01-15'), lesson('b', '2023-01-16')]
    };
    const saved = [];
    let persistedCalendar;
    const noop = async () => {};
    const tx = {
        schedule: { count: async () => 0, create: async ({ data }) => {
            persistedCalendar = JSON.parse(data.calendarJson);
            return { id: 'source' };
        } },
        roomFeature: { upsert: noop }, room: { upsert: noop },
        course: { upsert: noop }, shift: { upsert: noop },
        lesson: { count: async () => saved.length, createMany: async ({ data }) => saved.push(...data) },
        rule: { upsert: noop, deleteMany: noop }, violation: { deleteMany: noop }
    };
    const result = await importPrepared({ $transaction: fn => fn(tx) }, prepared, calendar);
    assert.equal(result.count, 2);
    assert.deepEqual(saved.map(l => l.firstSemester), [1, 0]);
    assert.deepEqual(saved.map(l => l.shiftId), ['turno', 'turno']);
    assert.deepEqual(persistedCalendar, calendar);
    assert.ok(saved.every(l => l.scheduleId === 'source'));
    assert.ok(prepared.lessons.every(l => !('firstSemester' in l)));
});
