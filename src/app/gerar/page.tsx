import { redirect } from 'next/navigation';
export default async function Page({ searchParams }: {
    searchParams: Promise<{
        schedule?: string;
    }>;
}) {
    const { schedule } = await searchParams;
    redirect('/horarios?new=1' + (schedule ? '&schedule=' + encodeURIComponent(schedule) : ''));
}
