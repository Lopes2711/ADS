import { CompareWorkspace } from '@/features/comparison/CompareWorkspace';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: {
  searchParams: Promise<{ left?: string; right?: string }>;
}) {
  const query = await searchParams;
  return <CompareWorkspace leftId={query.left} rightId={query.right} />;
}
