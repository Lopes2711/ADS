'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

type IconName = 'home' | 'calendar' | 'bell' | 'rooms' | 'shuffle' | 'upload';

const groups: { label: string; links: { href: string; label: string; icon: IconName }[] }[] = [
  {
    label: 'Visão geral',
    links: [{ href: '/', label: 'Painel inicial', icon: 'home' }],
  },
  {
    label: 'Planeamento',
    links: [
      { href: '/horarios', label: 'Horários e aulas', icon: 'calendar' },
      { href: '/alocacao', label: 'Salas', icon: 'rooms' },
      { href: '/mudancas', label: 'Alterações', icon: 'shuffle' },
    ],
  },
  {
    label: 'Controlo',
    links: [
      { href: '/regras', label: 'Regras e alertas', icon: 'bell' },
      { href: '/importar', label: 'Importar dados', icon: 'upload' },
    ],
  },
];

function NavIcon({ name }: { name: IconName }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'home': return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="m3.5 10 8.5-7 8.5 7"/><path d="M5.5 9v11h13V9M9 20v-6h6v6"/></svg>;
    case 'calendar': return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7.5 3v4M16.5 3v4M3.5 9.5h17M8 13h3M8 16.5h3M14 13h2"/></svg>;
    case 'bell': return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>;
    case 'rooms': return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M4 20V5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5V20M2.5 20h19M8 8h3v3H8zM14 8h3v3h-3zM8 14h3v6H8zM14 14h3v3h-3z"/></svg>;
    case 'shuffle': return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M4 4l5 5M14 14l7 7"/></svg>;
    case 'upload': return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M12 15V3m-4 4 4-4 4 4M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg>;
  }
}

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

function Brand() {
  return (
    <Link href="/" className="brand-lockup" aria-label="ISCTE Gestão de Horários — início">
      <span className="brand-symbol">H</span>
      <span className="brand-copy"><strong>ISCTE</strong><small>Gestão de Horários</small></span>
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const allLinks = groups.flatMap((group) => group.links);

  return (
    <>
      <aside className="sidebar">
        <Brand />
        <div className="sidebar-divider" />
        <nav aria-label="Navegação principal" className="sidebar-nav">
          {groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.links.map((link) => {
                const active = isActive(pathname, link.href);
                return (
                  <Link key={link.href} href={link.href} aria-current={active ? 'page' : undefined} className={`nav-link${active ? ' is-active' : ''}`}>
                    <span className="nav-icon"><NavIcon name={link.icon} /></span>
                    <span>{link.label}</span>
                    {active && <span className="nav-current-mark" />}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="sidebar-bottom-mark">IS</span>
          <span><strong>Ambiente académico</strong><small>Planeamento e qualidade</small></span>
        </div>
      </aside>

      <div className="mobile-navigation">
        <div className="mobile-brand-row"><Brand /><span className="mobile-app-label">Gestão académica</span></div>
        <nav aria-label="Navegação principal" className="mobile-nav-links">
          {allLinks.map((link) => {
            const active = isActive(pathname, link.href);
            return <Link key={link.href} href={link.href} aria-current={active ? 'page' : undefined} className={`mobile-nav-link${active ? ' is-active' : ''}`}><span className="nav-icon"><NavIcon name={link.icon} /></span>{link.label}</Link>;
          })}
        </nav>
      </div>
    </>
  );
}
