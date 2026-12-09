import Link from 'next/link';
import { adsService } from '@/infrastructure/composition';
import type { EvaluationResult } from '@/domain/scheduling';

const labels: Record<string, string> = {
  MAX_3H_CONSECUTIVAS: 'Aulas consecutivas da mesma UC',
  SHIFT_OVERLAP: 'Sobreposição do mesmo turno',
  GROUP_OVERLAP: 'Sobreposição da mesma turma',
  TEACHER_OVERLAP: 'Sobreposição do mesmo docente',
  ROOM_OVERLAP: 'Sobreposição de salas',
  ROOM_CAPACITY: 'Capacidade insuficiente',
  ROOM_TYPE: 'Requisito de sala não cumprido',
  MISSING_ROOM: 'Sala por atribuir',
  INVALID_INTERVAL: 'Intervalo inválido',
  CAMPUS_CALENDAR: 'Calendário de funcionamento',
  ACADEMIC_CALENDAR: 'Calendário académico'
};

function affectedLessons(result: EvaluationResult) {
  return new Set(result.findings.flatMap(f => [f.lessonId, f.relatedLessonId].filter(Boolean))).size;
}

function metricValue(value: { violations: number; evaluated: number; rate: number | null } | undefined) {
  if (!value) return '—';
  const rate = value.rate === null ? 'N/D' : value.rate.toFixed(2).replace('.', ',') + '%';
  return `${value.violations.toLocaleString('pt-PT')} / ${value.evaluated.toLocaleString('pt-PT')} · ${rate}`;
}

export async function CompareWorkspace({ leftId, rightId }: {
  leftId?: string;
  rightId?: string;
}) {
  const comparison = await adsService.compareSchedules(leftId, rightId);
  const left = comparison.left;
  const right = comparison.right;
  const leftSelected = left?.id
    ?? (comparison.schedules.some(s => s.id === leftId) ? leftId! : comparison.schedules[0]?.id ?? '');
  const rightSelected = right?.id
    ?? (comparison.schedules.some(s => s.id === rightId)
      ? rightId!
      : comparison.schedules.find(s => s.id !== leftSelected)?.id ?? '');

  const pairs = left && right
    ? left.evaluation.metrics.map(a => ({
        a,
        b: right.evaluation.metrics.find(m => m.code === a.code)
      }))
    : [];
  const comparable = pairs.filter(p => p.a.rate !== null && p.b?.rate !== null);
  const winsA = comparable.filter(p => p.a.rate! < p.b!.rate!).length;
  const winsB = comparable.filter(p => p.a.rate! > p.b!.rate!).length;
  const ties = comparable.length - winsA - winsB;

  return <>
    <div className="page-intro">
      <div>
        <p className="eyebrow">QUALIDADE DOS HORÁRIOS</p>
        <h1>Comparar horários</h1>
        <p className="subtitle">Escolhe duas versões guardadas para comparar os mesmos indicadores de qualidade.</p>
      </div>
    </div>

    <section className="panel">
      <form action="/comparar" method="get" className="comparison-controls">
        <label>
          <span>Horário A</span>
          <select name="left" defaultValue={leftSelected} required disabled={comparison.schedules.length === 0}>
            {comparison.schedules.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <div className="versus">VS</div>
        <label>
          <span>Horário B</span>
          <select name="right" defaultValue={rightSelected} required disabled={comparison.schedules.length < 2}>
            <option value="" disabled>Seleciona outra versão</option>
            {comparison.schedules.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <button type="submit" disabled={comparison.schedules.length < 2}>Comparar versões</button>
      </form>

      {comparison.error && <p className="notice bad" role="alert">{comparison.error}</p>}

      {comparison.schedules.length < 2 && <div className="empty-state">
        <h2>{comparison.schedules.length === 0 ? 'Ainda não existe um horário' : 'Só existe uma versão guardada'}</h2>
        <p>
          {comparison.schedules.length === 0
            ? 'Importa primeiro o horário de referência.'
            : 'Para comparar, cria uma nova versão a partir do horário original ou faz uma alteração que crie uma versão independente.'}
        </p>
        {comparison.schedules.length === 0
          ? <Link className="primary" href="/importar">Importar horário</Link>
          : <Link className="primary" href={'/gerar?schedule=' + comparison.schedules[0].id}>Criar novo horário</Link>}
      </div>}
    </section>

    {left && right && <>
      <div className="comparison-summary">
        <article className="comparison-card">
          <div className="comparison-card-head"><span className="side-label">A</span><span className="muted">Horário A</span></div>
          <h2>{left.name}</h2>
          <div className="comparison-stats">
            <div><strong>{left.evaluation.total.toLocaleString('pt-PT')}</strong><span>Aulas</span></div>
            <div><strong>{affectedLessons(left.evaluation).toLocaleString('pt-PT')}</strong><span>Aulas afetadas</span></div>
            <div><strong>{left.evaluation.findings.length.toLocaleString('pt-PT')}</strong><span>Incidências</span></div>
          </div>
        </article>
        <article className="comparison-card">
          <div className="comparison-card-head"><span className="side-label side-b">B</span><span className="muted">Horário B</span></div>
          <h2>{right.name}</h2>
          <div className="comparison-stats">
            <div><strong>{right.evaluation.total.toLocaleString('pt-PT')}</strong><span>Aulas</span></div>
            <div><strong>{affectedLessons(right.evaluation).toLocaleString('pt-PT')}</strong><span>Aulas afetadas</span></div>
            <div><strong>{right.evaluation.findings.length.toLocaleString('pt-PT')}</strong><span>Incidências</span></div>
          </div>
        </article>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Comparação por critério</h2>
            <p className="muted">A taxa corresponde à percentagem de aulas avaliáveis afetadas pela regra. Em todos os critérios, uma taxa menor é melhor.</p>
          </div>
        </div>
        <div className="comparison-verdict">
          <strong>{winsA} critérios favorecem A</strong>
          <strong>{winsB} critérios favorecem B</strong>
          <span>{ties} empates</span>
        </div>
        <div className="table-scroll">
          <table className="comparison-table">
            <thead>
              <tr><th>Critério</th><th>Horário A · afetadas / avaliadas · taxa</th><th>Horário B · afetadas / avaliadas · taxa</th><th>Diferença B − A</th><th>Melhor</th></tr>
            </thead>
            <tbody>
              {pairs.map(({ a, b }) => {
                const delta = b?.rate === null || b?.rate === undefined || a.rate === null ? null : b.rate - a.rate;
                const winner = delta === null ? 'N/D' : Math.abs(delta) < 0.000001 ? 'Empate' : delta < 0 ? 'B' : 'A';
                return <tr key={a.code}>
                  <td>{labels[a.code] ?? a.code}</td>
                  <td>{metricValue(a)}</td>
                  <td>{metricValue(b)}</td>
                  <td className={delta === null || Math.abs(delta) < 0.000001 ? '' : delta < 0 ? 'good' : 'bad'}>
                    {delta === null ? 'N/D' : (delta > 0 ? '+' : '') + delta.toFixed(2).replace('.', ',') + ' p.p.'}
                  </td>
                  <td><span className={winner === 'A' || winner === 'B' ? 'winner' : 'muted'}>{winner}</span></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        <p className="comparison-note">Não é calculada uma pontuação global: não foram definidos pesos para compensar a melhoria de uma regra com a pioria de outra.</p>
      </section>
      <p className="data-limitation">O horário de origem não contém docentes. A verificação de conflitos entre docentes fica ativa depois de atribuíres docentes às aulas na área Alterações.</p>
    </>}
  </>;
}
