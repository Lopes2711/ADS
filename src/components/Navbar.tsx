'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

const pages = [
  ['/horarios', 'Horários', '▤'],
  ['/alocacao', 'Salas', '▣'],
  ['/simulacoes', 'Alterações', '⇄'],
  ['/comparar', 'Comparar', '▥']
];

export function Navbar() {
  const path = usePathname();
  const schedule = useSearchParams().get('schedule');

  return <header className="app-sidebar">
    <Link className="brand" href="/horarios">
      <span className="brandmark">H</span>
      <span>Horários<small>Gestão académica</small></span>
    </Link>
    <nav aria-label="Navegação principal">
      {pages.map(([href, label, icon]) => <Link
        key={href}
        prefetch={false}
        aria-current={path === href ? 'page' : undefined}
        href={href + (href !== '/comparar' && schedule ? '?schedule=' + encodeURIComponent(schedule) : '')}
      >
        <span aria-hidden="true">{icon}</span>
        {label}
      </Link>)}
    </nav>
    <div className="navfoot">ISCTE · Gestão de horários</div>
  </header>;
}
