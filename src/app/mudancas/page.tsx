import { redirect } from 'next/navigation';
export default async function Page({ searchParams }: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(await searchParams)) {
        if (Array.isArray(v))
            v.forEach(x => query.append(k, x));
        else if (v !== undefined)
            query.set(k, v);
    }
    redirect('/simulacoes' + (query.size ? '?' + query.toString() : ''));
}
