import { redirect } from 'next/navigation';

export default async function Page({ searchParams }: {
  searchParams: Promise<{ schedule?: string }>;
}) {
  const { schedule } = await searchParams;
  const params = new URLSearchParams({ audit: '1' });
  if (schedule) params.set('schedule', schedule);
  redirect('/horarios?' + params.toString());
}
