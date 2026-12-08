'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
const pages = [['/', 'Visão geral', '⌂'], ['/horarios', 'Horários', '▤'], ['/alocacao', 'Alocação de salas', '▣'], ['/regras', 'Regras e violações', '✓'], ['/simulacoes', 'Alterações', '⇄'], ['/importar', 'Dados', '▥']];
export function Navbar() {
    const path = usePathname();
    const sid = useSearchParams().get('schedule');
    return <header>
        <Link className="brand" href="/">
            <span className="brandmark">A</span>
            <span>ADS<small>Gestão de horários</small></span>
        </Link>
        <nav aria-label="Navegação principal">
            {pages.map(([href, label, icon]) => <Link key={href} prefetch={false} aria-current={path === href ? 'page' : undefined} href={href + (sid ? '?schedule=' + encodeURIComponent(sid) : '')}>
                <span aria-hidden="true">
                    {icon}
                </span>
                {label}
            </Link>)}
        </nav>
        <div className="navfoot">Projeto académico · ISCTE</div>
    </header>;
}
