import { prisma } from '@/lib/prisma';
import { getMainSchedule } from '@/lib/scheduleData';
import { CsvImportForm } from '@/components/CsvImportForm';

// @next-codemod-ignore
export const instant = false;

export default async function ImportarPage() {
  const schedule = await getMainSchedule();
  const scheduleId = schedule?.id ?? '';
  const [coursesCount, shiftsCount, roomsCount, lessonsCount] = await Promise.all([
    prisma.course.count(),
    prisma.shift.count({ where: { lessons: { some: { scheduleId } } } }),
    prisma.room.count(),
    prisma.lesson.count({ where: { scheduleId } }),
  ]);

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-blue-700">Dados do horário</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">Importar horário</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Carregue o ficheiro de horários e o catálogo de salas. A aplicação atualiza os dados e verifica automaticamente as regras do horário.
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">Selecionar ficheiros</h2>
          <p className="mt-1 text-sm text-slate-600">São necessários os dois ficheiros CSV: o horário e o catálogo de salas.</p>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-5 text-amber-900">
          A importação substitui os dados atualmente carregados e elimina as versões alternativas guardadas. As regras configuradas são mantidas.
        </div>
        <CsvImportForm hasExistingData={Boolean(schedule)} />
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">Dados atualmente carregados</h2>
          <p className="mt-1 text-sm text-slate-600">{schedule ? schedule.name : 'Ainda não foi importado nenhum horário.'}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryCard label="Aulas" value={lessonsCount} />
          <SummaryCard label="Turnos" value={shiftsCount} />
          <SummaryCard label="Unidades curriculares" value={coursesCount} />
          <SummaryCard label="Salas" value={roomsCount} />
        </div>
      </section>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-950">{value.toLocaleString('pt-PT')}</p>
    </div>
  );
}
