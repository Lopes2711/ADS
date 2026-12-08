import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'Gestão de Horários | ISCTE',
  description: 'Consulte horários, verifique a sua qualidade e organize a atribuição de salas.',
};

// @next-codemod-ignore
export const instant = false;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-PT">
      <body>
        <div className="app-shell">
          <Navbar />
          <div className="app-workspace">
            <header className="workspace-bar">
              <div>
                <span className="workspace-kicker">ISCTE · SISTEMA ACADÉMICO</span>
                <span className="workspace-title">Gestão e planeamento de horários</span>
              </div>
              <span className="workspace-environment">Planeamento académico</span>
            </header>
            <main className="main-content">
              <div className="content-wrap">{children}</div>
            </main>
            <footer className="app-footer">
              <span>Gestão de Horários</span>
              <span>Ferramenta de apoio ao planeamento académico</span>
            </footer>
          </div>
        </div>
      </body>
    </html>
  );
}
