import { prisma } from './client';
import { searchFold } from '@/domain/scheduling';
import catalog from '../../../../data/calendar-targets.json';

export async function searchCalendarTargets(schedule: string, scope: string | null, input: string): Promise<string[]> {
  const query = searchFold(input.slice(0, 160));
  if (query.length < 2 || !['course', 'uc'].includes(scope ?? '')) return [];

  if (!schedule) {
    const source = scope === 'course' ? catalog.courses : catalog.units;
    return source.filter(value => searchFold(value).includes(query)).slice(0, 10);
  }

  const rows = scope === 'course'
    ? await prisma.$queryRaw<{ value: string | null }[]>`SELECT DISTINCT degreeSource AS value FROM Lesson WHERE scheduleId=${schedule} AND degreeSource IS NOT NULL AND instr(searchText,${query})>0`
    : await prisma.$queryRaw<{ value: string }[]>`SELECT DISTINCT c.name AS value FROM Lesson l JOIN Shift s ON l.shiftId=s.id JOIN Course c ON s.courseId=c.id WHERE l.scheduleId=${schedule} AND instr(l.searchText,${query})>0`;

  return [...new Set(
    rows.flatMap(row => scope === 'course'
      ? (row.value ?? '').split(',').map(value => value.trim())
      : [row.value ?? ''])
      .filter(value => searchFold(value).includes(query))
  )].sort((a, b) => a.localeCompare(b, 'pt-PT')).slice(0, 10);
}
