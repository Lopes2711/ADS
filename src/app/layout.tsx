import type { Metadata } from 'next';
import './globals.css';
import { Suspense } from 'react';
import { Navbar } from '@/components/Navbar';
export const metadata: Metadata = {
    title: 'Gestão de Horários ISCTE',
    description: 'Projeto 1 — Arquitetura e Desenho de Software',
};
export default function RootLayout({ children }: {
    children: React.ReactNode;
}) {
    return (<html lang="pt">
        <body className="min-h-screen bg-slate-50 text-slate-900">
            <Suspense>
                <Navbar />
            </Suspense>
            <main>
                {children}
            </main>
        </body>
    </html>);
}
