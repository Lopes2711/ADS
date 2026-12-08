import { adsService } from '@/infrastructure/composition';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const results = await adsService.searchCalendarTargets(
    params.get('schedule') ?? '',
    params.get('scope'),
    params.get('q') ?? ''
  );
  return Response.json(results);
}
