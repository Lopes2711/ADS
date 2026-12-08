import { prisma } from '@/lib/prisma';
import { searchFold } from '@/lib/domain';
import catalog from '../../../../data/calendar-targets.json';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
    const params = new URL(request.url).searchParams, schedule = params.get('schedule') ?? '', scope = params.get('scope'), q = searchFold((params.get('q') ?? '').slice(0, 160));
    if (q.length < 2 || !['course', 'uc'].includes(scope ?? ''))
        return Response.json([]);
    if (!schedule)
        return Response.json((scope === 'course' ? catalog.courses : catalog.units).filter(s => searchFold(s).includes(q)).slice(0, 10));
    // Fetch distinct labels only (not the lesson records), on demand.
    const rows = scope === 'course' ? await prisma.$queryRaw<{
        value: string | null;
    }[]> `SELECT DISTINCT degreeSource AS value FROM Lesson WHERE scheduleId=${schedule} AND degreeSource IS NOT NULL AND instr(searchText,${q})>0` : await prisma.$queryRaw<{
        value: string;
    }[]> `SELECT DISTINCT c.name AS value FROM Lesson l JOIN Shift s ON l.shiftId=s.id JOIN Course c ON s.courseId=c.id WHERE l.scheduleId=${schedule} AND instr(l.searchText,${q})>0`;
    const values = [...new Set(rows.flatMap(r => scope === 'course' ? (r.value ?? '').split(',').map(s => s.trim()) : [r.value ?? '']).filter(s => searchFold(s).includes(q)))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    return Response.json(values.slice(0, 10));
}
