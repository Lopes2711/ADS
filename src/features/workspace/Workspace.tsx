import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PAGE_SIZE, type Query, type Mode } from '@/application/contracts/workspace';
import { adsService } from '@/infrastructure/composition';
import { suggestions, enrolled, noRoom, type EvaluationResult } from '@/domain/scheduling';
import { changeAction, ruleAction } from '@/app/actions';
import { PendingButton, SplitForm, ConfigureCalendarForm, ImportCalendarForm, GenerateForm } from './components/Pending';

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

const date = (d: Date) => d.toISOString().slice(0, 10);
const time = (d: Date) => d.toISOString().slice(11, 16);
const displayGroup = (value: string | null | undefined) =>
  value?.replace(/~ads:[^,:]+:([ab])/g, (_, side) => ' · ' + side.toUpperCase()) || '—';

function ImpactPanel({ history, scheduleId }: {
  history: { kind: string; detail: string; beforeJson: string; afterJson: string };
  scheduleId: string;
}) {
  let detail: { analysisScope?: string; affectedDays?: string[]; generation?: { total: number; changed: number; unresolved: number } };
  let before: EvaluationResult;
  let after: EvaluationResult;
  try {
    detail = JSON.parse(history.detail);
    before = JSON.parse(history.beforeJson);
    after = JSON.parse(history.afterJson);
  } catch {
    return <section className="panel"><h2>Impacto da alteração</h2><p className="notice bad">Não foi possível interpretar o relatório desta versão.</p></section>;
  }

  const metrics = after.metrics.map(metric => ({
    after: metric,
    before: before.metrics.find(item => item.code === metric.code)
  }));
  const newFindings = after.findings;
  const resolvedFindings = before.findings;
  const formatMetric = (metric: EvaluationResult['metrics'][number] | undefined) => {
    if (!metric) return '—';
    const rate = metric.rate === null ? 'N/D' : metric.rate.toFixed(2).replace('.', ',') + '%';
    return `${metric.violations} / ${metric.evaluated} · ${rate}`;
  };

  return <section className="panel impact-panel">
    <div className="panel-heading">
      <div>
        <p className="eyebrow">R8 · AVALIAÇÃO DO IMPACTO</p>
        <h2>Resultado: {history.kind}</h2>
        <p className="muted">{detail.analysisScope === 'horario-completo'
          ? 'O horário completo foi avaliado antes e depois da geração.'
          : `Foram reavaliadas as datas afetadas: ${(detail.affectedDays ?? []).join(', ')}.`}</p>
      </div>
      <Link href={`/horarios?schedule=${scheduleId}&audit=1`} className="secondary-link">Validar horário completo</Link>
    </div>

    {detail.generation && <div className="audit-summary">
      <div><strong>{detail.generation.total.toLocaleString('pt-PT')}</strong><span>Aulas no horário gerado</span></div>
      <div><strong>{detail.generation.changed.toLocaleString('pt-PT')}</strong><span>Aulas com proposta aplicada</span></div>
      <div><strong className={detail.generation.unresolved > 0 ? 'bad' : 'good'}>{detail.generation.unresolved.toLocaleString('pt-PT')}</strong><span>Aulas por resolver</span></div>
    </div>}

    <div className="impact-outcomes">
      <div><strong>{newFindings.length.toLocaleString('pt-PT')}</strong><span>Novas violações</span></div>
      <div><strong>{resolvedFindings.length.toLocaleString('pt-PT')}</strong><span>Violações resolvidas</span></div>
    </div>

    <div className="table-scroll">
      <table className="comparison-table">
        <thead><tr><th>Critério</th><th>Antes · afetadas / avaliadas · taxa</th><th>Depois · afetadas / avaliadas · taxa</th><th>Diferença</th></tr></thead>
        <tbody>
          {metrics.map(({ after: a, before: b }) => {
            const delta = b?.rate === null || b?.rate === undefined || a.rate === null ? null : a.rate - b.rate;
            return <tr key={a.code}>
              <td>{labels[a.code] ?? a.code}</td>
              <td>{formatMetric(b)}</td>
              <td>{formatMetric(a)}</td>
              <td className={delta === null || Math.abs(delta) < 0.000001 ? '' : delta < 0 ? 'good' : 'bad'}>
                {delta === null ? 'N/D' : (delta > 0 ? '+' : '') + delta.toFixed(2).replace('.', ',') + ' p.p.'}
              </td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>

    {(newFindings.length > 0 || resolvedFindings.length > 0) && <div className="impact-findings">
      {newFindings.length > 0 && <div>
        <h3 className="bad">Novas violações</h3>
        {newFindings.slice(0, 8).map((finding, i) => <p key={finding.code + finding.lessonId + i}>
          <strong>{labels[finding.code] ?? finding.code}:</strong> {finding.description}
        </p>)}
        {newFindings.length > 8 && <small>Mais {newFindings.length - 8} violações novas.</small>}
      </div>}
      {resolvedFindings.length > 0 && <div>
        <h3 className="good">Violações resolvidas</h3>
        {resolvedFindings.slice(0, 8).map((finding, i) => <p key={finding.code + finding.lessonId + i}>
          <strong>{labels[finding.code] ?? finding.code}:</strong> {finding.description}
        </p>)}
        {resolvedFindings.length > 8 && <small>Mais {resolvedFindings.length - 8} violações resolvidas.</small>}
      </div>}
    </div>}
    <p className="comparison-note">Uma taxa menor representa uma melhoria. A avaliação ad hoc limita-se às datas afetadas, mas inclui todas as aulas dessas datas.</p>
  </section>;
}

export async function Workspace({ mode, query }: { mode: Mode; query: Query }) {
  const view = await adsService.workspace(mode, query);
  const { calendar, schedule, schedules, sid, count, page, lessons, rules, rooms, selected, neighbors, evaluation, history } = view;

  if (!schedule && mode !== 'importar') redirect('/importar');

  const creatingSchedule = mode === 'horarios' && query.new === '1';
  const base = mode === 'alocacao' ? '/alocacao' : mode === 'mudancas' ? '/simulacoes' : mode === 'importar' ? '/importar' : '/horarios';
  const title = creatingSchedule
    ? 'Criar horário'
    : mode === 'alocacao'
      ? 'Salas'
      : mode === 'mudancas'
        ? 'Alterações'
        : mode === 'importar'
          ? 'Configuração inicial'
          : 'Horários';
  const description = creatingSchedule
    ? 'Gera uma nova versão a partir de um horário existente, sem alterar a versão de origem.'
    : mode === 'alocacao'
      ? 'Seleciona uma aula para encontrar e atribuir uma sala compatível.'
      : mode === 'mudancas'
        ? 'Altera os inscritos, o horário, o docente ou divide um turno.'
        : mode === 'importar'
          ? 'Importa os dados de origem e define o calendário académico.'
          : 'Consulta as aulas, valida as regras e cria novas versões.';

  const href = (extra: Query) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ schedule: sid, ...extra })) {
      if (value) params.set(key, value);
    }
    return base + '?' + params.toString();
  };

  const findingPages = Math.ceil((evaluation?.findings.length ?? 0) / PAGE_SIZE) || 1;
  const findingPage = Math.max(1, Math.min(findingPages, Math.floor(Number(query.findingPage) || 1)));
  const visibleFindings = evaluation?.findings.slice((findingPage - 1) * PAGE_SIZE, findingPage * PAGE_SIZE) ?? [];
  const eligible = mode === 'alocacao' && selected ? suggestions(selected, rooms, neighbors, calendar) : [];
  const roomPages = Math.ceil(eligible.length / PAGE_SIZE) || 1;
  const roomPage = Math.max(1, Math.min(roomPages, Math.floor(Number(query.roomPage) || 1)));
  const hidden = (kind: string) => <>
    <input type="hidden" name="schedule" value={sid} />
    <input type="hidden" name="lesson" value={selected?.id ?? ''} />
    <input type="hidden" name="kind" value={kind} />
  </>;

  return <>
    <div className="page-intro">
      <div>
        <p className="eyebrow">GESTÃO DE HORÁRIOS · ISCTE</p>
        <h1>{title}</h1>
        <p className="subtitle">{description}</p>
      </div>
      {schedule && <div className="schedule-switcher">
        {!creatingSchedule && <form action={base} method="get">
          <label>
            <span>Versão de horário</span>
            <select name="schedule" defaultValue={sid}>
              {schedules.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <button type="submit" className="secondary">Abrir</button>
        </form>}
        {mode === 'horarios' && !creatingSchedule && <Link className="primary" href={'/gerar?schedule=' + sid}>Criar horário</Link>}
        {!creatingSchedule && <Link href="/comparar">Comparar versões</Link>}
      </div>}
    </div>

    {query.error && <p className="notice bad" role="alert">{query.error}</p>}

    {history && schedule && <ImpactPanel history={history} scheduleId={sid} />}

    {mode === 'importar' && <>
      {!schedule
        ? <section className="panel">
            <h2>Importar horário de referência</h2>
            <p className="muted">Os dados são carregados dos ficheiros de origem incluídos no projeto.</p>
            <ImportCalendarForm />
          </section>
        : <section className="panel">
            <h2>Calendário académico</h2>
            {calendar && <div className="calendar-summary">
              <div><span>1.º semestre</span><strong>{calendar.start1} — {calendar.end1}</strong></div>
              <div><span>2.º semestre</span><strong>{calendar.start2} — {calendar.end2}</strong></div>
            </div>}
            <ConfigureCalendarForm schedule={sid} initial={calendar ?? undefined} />
          </section>}
    </>}

    {creatingSchedule && schedule && <>
      <GenerateForm key={sid} schedule={sid} />
      <Link href={'/horarios?schedule=' + sid} className="clear-link">Cancelar e voltar ao horário</Link>
    </>}

    {mode !== 'importar' && !creatingSchedule && <>
      {!calendar && <p className="notice">Falta definir o calendário académico. <Link href={'/importar?schedule=' + sid}>Definir calendário</Link>.</p>}

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{mode === 'horarios' ? 'Aulas do horário' : mode === 'alocacao' ? 'Escolher aula' : 'Escolher aula a alterar'}</h2>
            <p className="muted">{count.toLocaleString('pt-PT')} aulas nesta versão</p>
          </div>
        </div>

        <form action={base} method="get" className="lesson-filters">
          <input type="hidden" name="schedule" value={sid} />
          <label className="search-field">
            <span>Pesquisar</span>
            <input name="q" defaultValue={query.q} placeholder="UC, turno, turma, sala ou docente" />
          </label>
          <label>
            <span>Data</span>
            <input name="day" type="date" defaultValue={query.day} />
          </label>
          <button type="submit">Filtrar</button>
          {(query.q || query.day) && <Link href={base + '?schedule=' + sid} className="clear-link">Limpar filtros</Link>}
        </form>

        {lessons.length === 0 ? <div className="empty-state"><p>Não foram encontradas aulas com estes filtros.</p></div> : <div className="table-scroll">
          <table className="lesson-table">
            <thead>
              <tr><th>Data e hora</th><th>Unidade curricular / turno</th><th>Turma / inscritos</th><th>Docente</th><th>Sala</th><th></th></tr>
            </thead>
            <tbody>
              {lessons.map(lesson => <tr key={lesson.id}>
                <td><strong>{date(lesson.startTime)}</strong><span>{time(lesson.startTime)}–{time(lesson.endTime)}</span></td>
                <td><strong>{lesson.shift.course.name}</strong><span>{lesson.shift.name}</span></td>
                <td>{displayGroup(lesson.groups)}<span>{enrolled(lesson)} inscritos</span></td>
                <td>{lesson.teacherName ?? 'Por atribuir'}</td>
                <td>{lesson.room?.name ?? lesson.sourceRoom ?? 'Por atribuir'}</td>
                <td><Link href={href({ lesson: lesson.id, roomPage: '1' })}>{mode === 'horarios' ? 'Detalhes' : 'Selecionar'}</Link></td>
              </tr>)}
            </tbody>
          </table>
        </div>}

        {count > PAGE_SIZE && <div className="pagination">
          {page > 1 && <Link href={href({ page: String(page - 1), lesson: '' })}>← Anterior</Link>}
          <span>Página {page} de {Math.ceil(count / PAGE_SIZE)}</span>
          {page < Math.ceil(count / PAGE_SIZE) && <Link href={href({ page: String(page + 1), lesson: '' })}>Seguinte →</Link>}
        </div>}
      </section>

      {mode === 'horarios' && <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Validação de regras</h2>
            <p className="muted">Verifica conflitos de turnos, turmas, docentes e salas, capacidade, requisitos e calendários.</p>
          </div>
          <Link className="primary" href={href({ audit: '1', page: '1', findingPage: '1', lesson: '' })}>Validar horário</Link>
        </div>
        {!evaluation
          ? <p className="empty-state">A validação ainda não foi executada para esta versão.</p>
          : <>
              <div className="audit-summary">
                <div><strong>{evaluation.total.toLocaleString('pt-PT')}</strong><span>Aulas avaliadas</span></div>
                <div><strong>{evaluation.findings.length.toLocaleString('pt-PT')}</strong><span>Incidências encontradas</span></div>
              </div>
              <div className="table-scroll">
                <table className="metrics-table">
                  <thead><tr><th>Regra</th><th>Aulas afetadas</th><th>Aulas avaliáveis</th><th>Taxa de afetação</th></tr></thead>
                  <tbody>
                    {evaluation.metrics.map(metric => <tr key={metric.code}>
                      <td>{labels[metric.code] ?? metric.code}</td>
                      <td>{metric.violations.toLocaleString('pt-PT')}</td>
                      <td>{metric.evaluated.toLocaleString('pt-PT')}</td>
                      <td>{metric.rate === null ? 'N/D' : metric.rate.toFixed(2).replace('.', ',') + '%'}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
              <div className="findings-heading"><h3>Violações encontradas</h3><span>{evaluation.findings.length.toLocaleString('pt-PT')} incidências</span></div>
              {evaluation.findings.length === 0
                ? <p className="good">Não foram encontradas violações nas regras avaliadas.</p>
                : <div className="finding-list">
                    {visibleFindings.map((finding, index) => <div className="finding" key={finding.code + finding.lessonId + (finding.relatedLessonId ?? '') + index}>
                      <div><strong>{labels[finding.code] ?? finding.code}</strong><span>{finding.description}</span></div>
                      <Link href={'/horarios?schedule=' + sid + '&lesson=' + finding.lessonId}>Ver aula</Link>
                    </div>)}
                    {findingPages > 1 && <div className="pagination">
                      {findingPage > 1 && <Link href={href({ audit: '1', findingPage: String(findingPage - 1), lesson: '' })}>← Anterior</Link>}
                      <span>Página {findingPage} de {findingPages}</span>
                      {findingPage < findingPages && <Link href={href({ audit: '1', findingPage: String(findingPage + 1), lesson: '' })}>Seguinte →</Link>}
                    </div>}
                  </div>}
              <Link href={"/comparar?left=" + sid} className="text-link">Comparar esta versão com outra →</Link>
            </>}
        <details className="rule-settings">
          <summary>Configurar regras</summary>
          <p className="muted">Ativa ou desativa regras e ajusta o limite da duração consecutiva.</p>
          {rules.map(rule => <form action={ruleAction} key={rule.id} className="ruleline">
            <input type="hidden" name="id" value={rule.id} />
            <strong>{labels[rule.code] ?? rule.name}</strong>
            <label><input type="checkbox" name="active" defaultChecked={rule.isActive} /> Ativa</label>
            <select name="severity" defaultValue={rule.severity}>
              <option value="ERRO">Erro</option>
              <option value="AVISO">Aviso</option>
            </select>
            {rule.code === 'MAX_3H_CONSECUTIVAS' && <label>Limite (minutos)
              <input type="number" name="minutes" min="1" max="1440" defaultValue={JSON.parse(rule.parameters ?? '{}').maxDurationMinutes ?? 180} />
            </label>}
            <PendingButton>Guardar</PendingButton>
          </form>)}
        </details>
      </section>}

      {selected && <section className="panel selected-lesson">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">AULA SELECIONADA</p>
            <h2>{selected.shift.course.name} · {selected.shift.name}</h2>
            <p className="muted">{date(selected.startTime)} · {time(selected.startTime)}–{time(selected.endTime)} · {enrolled(selected)} inscritos · {selected.teacherName ?? 'Docente por atribuir'}</p>
          </div>
          <Link href={href({ lesson: '' })} className="clear-link">Fechar</Link>
        </div>
        {mode === 'horarios' && <div className="selected-actions">
          <Link className="primary" href={'/alocacao?schedule=' + sid + '&lesson=' + selected.id}>Atribuir sala</Link>
          <Link className="secondary-link" href={'/simulacoes?schedule=' + sid + '&lesson=' + selected.id}>Alterar esta aula</Link>
        </div>}

        {mode === 'alocacao' && <>
          {noRoom(selected)
            ? <p>Esta aula não necessita de sala.</p>
            : eligible.length === 0
              ? <p className="notice">Não foi encontrada nenhuma sala que cumpra os requisitos e esteja livre neste horário.</p>
              : <div className="room-suggestions">
                  <h3>Salas elegíveis</h3>
                  <p className="muted">Ordenadas pela menor capacidade excedente.</p>
                  {eligible.slice((roomPage - 1) * PAGE_SIZE, roomPage * PAGE_SIZE).map(room => <div className="room-option" key={room.id}>
                    <div><strong>{room.name}</strong><span>{room.capacity} lugares · {room.capacity - enrolled(selected)} livres</span></div>
                    <form action={changeAction}>
                      {hidden('Sala')}
                      <input type="hidden" name="value" value={room.id} />
                      <PendingButton>Atribuir sala</PendingButton>
                    </form>
                  </div>)}
                  {eligible.length > PAGE_SIZE && <div className="pagination">
                    {roomPage > 1 && <Link href={href({ roomPage: String(roomPage - 1) })}>← Anterior</Link>}
                    <span>{roomPage} / {roomPages}</span>
                    {roomPage < roomPages && <Link href={href({ roomPage: String(roomPage + 1) })}>Seguinte →</Link>}
                  </div>}
                </div>}
        </>}

        {mode === 'mudancas' && <>
          <div className="editor-grid">
            <section className="editor-card">
              <h3>Alterar data e hora</h3>
              <form action={changeAction} className="stack">
                {hidden('Horário')}
                <label>Nova data<input name="value" type="date" defaultValue={date(selected.startTime)} required /></label>
                <label>Hora de início<input name="extra" type="time" min="08:00" max="22:00" step="1800" defaultValue={time(selected.startTime)} required /></label>
                <p className="muted">A duração atual é preservada.</p>
                <PendingButton>Guardar versão</PendingButton>
              </form>
            </section>
            <section className="editor-card">
              <h3>Desdobrar turno</h3>
              <SplitForm key={selected.id} schedule={sid} lesson={selected.id} students={enrolled(selected)} day={date(selected.startTime)} time={time(selected.startTime)} />
            </section>
            <section className="editor-card">
              <h3>Alterar inscritos</h3>
              <form action={changeAction} className="stack">
                {hidden('Inscritos')}
                <label>Número de inscritos<input type="number" name="value" min="0" max="10000" defaultValue={enrolled(selected)} required /></label>
                <PendingButton>Guardar versão</PendingButton>
              </form>
            </section>
            <section className="editor-card">
              <h3>Alterar docente do turno</h3>
              <form action={changeAction} className="stack">
                {hidden('Docente')}
                <label>Nome do docente<input type="text" name="value" maxLength={120} defaultValue={selected.teacherName ?? ''} placeholder="Introduzir docente" required /></label>
                <p className="muted">A alteração aplica-se a todas as aulas deste turno nesta nova versão.</p>
                <PendingButton>Guardar versão</PendingButton>
              </form>
            </section>
          </div>
        </>}
      </section>}
    </>}
  </>;
}
