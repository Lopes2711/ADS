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
        new?: string;
        audit?: string;
        findingPage?: string;
        roomPage?: string;
    }>;
}) {
    return <Workspace mode="horarios" query={await searchParams} />;
}
