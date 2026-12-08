import { Workspace } from '@/features/workspace/Workspace';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: {
    searchParams: Promise<{
        schedule?: string;
        q?: string;
        day?: string;
        page?: string;
        lesson?: string;
        error?: string;
    }>;
}) {
    return <Workspace mode="alocacao" query={await searchParams} />;
}
