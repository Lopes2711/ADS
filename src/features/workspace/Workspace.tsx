import Link from 'next/link';
import Form from 'next/form';
import { redirect } from 'next/navigation';
import { PAGE_SIZE, type Query, type Mode } from '@/application/contracts/workspace';
import { adsService } from '@/infrastructure/composition';
import { suggestions, enrolled, noRoom, obsoleteRule, type evaluate } from '@/domain/scheduling';
import { changeAction, ruleAction } from '@/app/actions';
import { GenerateForm, PendingButton, SplitForm, ConfigureCalendarForm, ImportCalendarForm } from './components/Pending';
import report from '../../../docs/import-report.json';
import catalog from '../../../data/calendar-targets.json';
const labels: Record<string, string> = {
    MAX_3H_CONSECUTIVAS: 'Duração consecutiva',
    SHIFT_OVERLAP: 'Conflitos de turnos',
    GROUP_OVERLAP: 'Conflitos de turmas',
    ROOM_OVERLAP: 'Conflitos de salas',
    ROOM_CAPACITY: 'Capacidade',
    ROOM_TYPE: 'Características da sala',
    MISSING_ROOM: 'Sem sala',
    INVALID_INTERVAL: 'Intervalo inválido',
    CAMPUS_CALENDAR: 'Calendário de funcionamento',
    ACADEMIC_CALENDAR: 'Calendário académico'
};
const date = (d: Date) => d.toISOString().slice(0, 10), time = (d: Date) => d.toISOString().slice(11, 16);
const displayGroup = (value: string | null | undefined) => value?.replace(/~ads:[^,:]+:([ab])/g, (_, s) => ' · ' + s.toUpperCase()) || '—';
export async function Workspace({ mode, query }: {
    mode: Mode;
    query: Query;
}) {
    const { calendar, schedule, schedules, sid, count, total, page, lessons, rules, rooms, selected, history, roomCount, neighbors, evaluation, range } = await adsService.workspace(mode, query);
    if (!schedule && mode !== 'importar') redirect('/importar');
    const base = `/${mode === 'home' ? '' : mode === 'mudancas' ? 'simulacoes' : mode}`;
    const href = (extra: Query) => {
        const p = new URLSearchParams();
        for (const [k, v] of Object.entries({ ...query, schedule: sid, ...extra }))
            if (v)
                p.set(k, v);
        return base + '?' + p;
    };
    const rulePage = Math.max(1, Math.min(Math.ceil((evaluation?.findings.length ?? 0) / PAGE_SIZE) || 1, Math.floor(Number(query.page) || 1)));
    const eligible = mode === 'alocacao' && selected ? suggestions(selected, rooms, neighbors, calendar) : [];
    const roomPages = Math.ceil(eligible.length / PAGE_SIZE) || 1;
    const roomPage = Math.max(1, Math.min(roomPages, Math.floor(Number(query.roomPage) || 1)));
    const hidden = (kind: string) => <>
        <input type="hidden" name="schedule" value={sid} />
        <input type="hidden" name="lesson" value={selected?.id} />
        <input type="hidden" name="kind" value={kind} />
    </>;
    const pager = (p: number, n: number) => <div className="pagination">
        {p > 1 && <Link prefetch={false} href={href({ page: String(p - 1), lesson: '' })}>← Anterior</Link>}
        <span>{p} / {n}</span>
        {p < n && <Link prefetch={false} href={href({ page: String(p + 1), lesson: '' })}>Seguinte →</Link>}
    </div>;
    return <>
        <div className="pagehead">
            <h1>
                {{
                    home: 'Visão geral',
                    horarios: 'Horários',
                    regras: 'Regras e violações',
                    alocacao: 'Alocação de salas',
                    mudancas: 'Alterações',
                    importar: 'Dados'
                }[mode]}
            </h1>
            {mode === 'horarios' && schedule && <Link prefetch={false} className="primary" href={'/horarios?schedule=' + sid + '&new=1'}>+ Novo horário</Link>}
        </div>
        {query.error && <p className="notice bad" role="alert">
            {query.error}
        </p>}
        {!schedule ? <p className="notice">Defina o calendário de origem e importe os dados para começar.</p> : <Form action={base} prefetch={false} className="schedulebar">
            {query.new === '1' && <input type="hidden" name="new" value="1" />}
            <label>{query.new === '1' ? 'Horário de referência' : 'Horário'} <select name="schedule" defaultValue={sid}>
                {schedules.map(s => <option key={s.id} value={s.id}>
                    {s.name}
                </option>)}
            </select></label>
            <button>Selecionar</button>
            {schedule.parentId && <Link prefetch={false} href={base + '?schedule=' + schedule.parentId}>Versão anterior</Link>}
            {schedule.parentId && ['horarios', 'mudancas'].includes(mode) && <Link prefetch={false} href={href({ impact: query.impact === '1' ? '' : '1', new: '' })}>
                {query.impact === '1' ? 'Ocultar impacto' : 'Ver impacto'}
            </Link>}
        </Form>}
        {mode === 'home' && <>
            <div className="grid">
                {[['Aulas', total], ['Salas', roomCount], ['Horários guardados', schedules.length]].map(([k, v]) => <div className="stat" key={k}>
                    <small>
                        {k}
                    </small>
                    <strong>
                        {Number(v).toLocaleString('pt-PT')}
                    </strong>
                </div>)}
            </div>
            <div className="grid tasks">
                {[['/horarios', 'Horários'], ['/alocacao', 'Alocação de salas'], ['/simulacoes', 'Alterações'], ['/regras', 'Regras e violações']].map(([url, title]) => <Link prefetch={false} className="task" key={url} href={url + '?schedule=' + sid}>
                    <h2>
                        {title}
                    </h2>
                    <span>Abrir →</span>
                </Link>)}
            </div>
        </>}
        {mode === 'horarios' && query.new === '1' && schedule && <>
            {calendar ? <GenerateForm key={sid} schedule={sid} /> : <p className="notice">Defina primeiro o <Link prefetch={false} href={'/importar?schedule=' + sid}>calendário do horário de referência</Link>.</p>}
            <Link prefetch={false} href={'/horarios?schedule=' + sid}>Cancelar</Link>
        </>}
        {mode === 'importar' && <>
            {!schedule ? <section className="panel">
                <h2>Primeiro horário</h2>
                <p>Datas do CSV: {catalog.firstDate} a {catalog.lastDate}</p>
                <ImportCalendarForm />
            </section> : null}
            <section className="panel">
                <h2>
                    {schedule ? 'Dados importados' : 'Ficheiros de origem'}
                </h2>
                <div className="grid">
                    {[['Registos de origem', report.sourceRows], ['Aulas', report.imported], ['Duplicados', report.duplicateLines.length], ['Rejeitados', report.rejected.length]].map(([k, v]) => <div className="stat" key={k}>
                        <small>
                            {k}
                        </small>
                        <strong>
                            {v}
                        </strong>
                    </div>)}
                </div>
            </section>
            {schedule && <section className="panel">
                <h2>Calendário académico</h2>
                {calendar ? <>
                    <div className="grid">
                        <div>
                            <strong>1.º semestre</strong>
                            <p>{calendar.start1} a {calendar.end1}</p>
                        </div>
                        <div>
                            <strong>2.º semestre</strong>
                            <p>{calendar.start2} a {calendar.end2}</p>
                        </div>
                    </div>
                    {calendar.breaks.length > 0 && <table>
                        <thead>
                            <tr>
                                <th>Início</th>
                                <th>Fim</th>
                                <th>Âmbito</th>
                            </tr>
                        </thead>
                        <tbody>
                            {calendar.breaks.map((b, i) => <tr key={i}>
                                <td>
                                    {b.start}
                                </td>
                                <td>
                                    {b.end}
                                </td>
                                <td>
                                    {b.scope === 'all' ? 'Todas as UCs' : b.scope === 'course' ? 'Curso · ' + b.target : 'UC · ' + b.target}
                                </td>
                            </tr>)}
                        </tbody>
                    </table>}
                    {!schedule.parentId && <details>
                        <summary>Corrigir calendário de origem</summary>
                        <ConfigureCalendarForm key={sid} schedule={sid} initial={calendar} />
                    </details>}
                </> : <>
                    {range?._min.startTime && range?._max.startTime && <p>Datas do CSV: {date(range._min.startTime)} a {date(range._max.startTime)}</p>}
                    <ConfigureCalendarForm key={sid} schedule={sid} />
                </>}
            </section>}
        </>}
        {mode === 'regras' && <>
            <section className="panel">
                <div className="pagehead">
                    <h2>Auditoria</h2>
                    <Link prefetch={false} className="primary" href={href({ audit: '1', page: '1' })}>Avaliar horário</Link>
                </div>
                {evaluation && <table>
                    <thead>
                        <tr>
                            <th>Regra</th>
                            <th>Afetadas</th>
                            <th>Avaliáveis</th>
                            <th>Não avaliadas</th>
                            <th>Taxa</th>
                        </tr>
                    </thead>
                    <tbody>
                        {evaluation.metrics.map(m => <tr key={m.code}>
                            <td>
                                {labels[m.code] ?? m.code}
                            </td>
                            <td>
                                {m.violations}
                            </td>
                            <td>
                                {m.evaluated}
                            </td>
                            <td>
                                {m.unknownOrNotApplicable}
                            </td>
                            <td>
                                {m.rate === null ? 'N/D' : m.rate.toFixed(2) + '%'}
                            </td>
                        </tr>)}
                    </tbody>
                </table>}
            </section>
            <section className="panel">
                <h2>Configurar regras</h2>
                <p><strong>Calendários de funcionamento e académico</strong> · obrigatórios</p>
                {!calendar && <p>
                    <Link prefetch={false} href={'/importar?schedule=' + sid}>Definir calendário académico</Link>
                </p>}
                {rules.map(r => <form action={ruleAction} key={r.id} className="ruleline">
                    <input type="hidden" name="id" value={r.id} />
                    <strong>
                        {r.name}
                    </strong>
                    <label><input type="checkbox" name="active" defaultChecked={r.isActive} /> Ativa</label>
                    <select name="severity" defaultValue={r.severity}>
                        <option>ERRO</option>
                        <option>AVISO</option>
                    </select>
                    {r.code === 'MAX_3H_CONSECUTIVAS' && <label>Minutos <input type="number" name="minutes" min="1" max="1440" defaultValue={JSON.parse(r.parameters ?? '{}').maxDurationMinutes ?? 180} /></label>}
                    <PendingButton>Guardar</PendingButton>
                </form>)}
            </section>
            {evaluation && <section className="panel">
                <h2>Violações ({evaluation.findings.length})</h2>
                <table>
                    <thead>
                        <tr>
                            <th>Regra</th>
                            <th>Descrição</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        {evaluation.findings.slice((rulePage - 1) * PAGE_SIZE, rulePage * PAGE_SIZE).map((f, i) => <tr key={i}>
                            <td>
                                {labels[f.code] ?? f.code}
                            </td>
                            <td>
                                {f.description}
                            </td>
                            <td>
                                <Link prefetch={false} href={'/horarios?schedule=' + sid + '&lesson=' + f.lessonId}>Aula</Link>
                            </td>
                        </tr>)}
                    </tbody>
                </table>
                {pager(rulePage, Math.ceil(evaluation.findings.length / PAGE_SIZE) || 1)}
            </section>}
        </>}
        {history && <section className="panel">
            <h2>Impacto · {history.kind}</h2>
            {(() => {
                const detail = JSON.parse(history.detail) as {
                    generation?: { total: number; unresolved: number; changed: number };
                    analysisScope?: string;
                    affectedDays?: string[];
                };
                const generation = detail.generation;
                const before = JSON.parse(history.beforeJson) as ReturnType<typeof evaluate>, after = JSON.parse(history.afterJson) as ReturnType<typeof evaluate>;
                const key = (f: typeof after.findings[number]) => [f.code, ...[f.lessonId, f.relatedLessonId ?? ''].sort()].join('|');
                before.findings = before.findings.filter(f => !obsoleteRule(f.code));
                after.findings = after.findings.filter(f => !obsoleteRule(f.code));
                after.metrics = after.metrics.filter(m => !obsoleteRule(m.code));
                const old = new Set(before.findings.map(key)), now = new Set(after.findings.map(key));
                return <>
                    <div className="grid">
                        {(generation ? [['Aulas', generation.total], ['Com proposta', generation.changed], ['Sem solução', generation.unresolved]] : [['Ocorrências nas datas', after.total], ['Novas incidências', after.findings.filter(f => !old.has(key(f))).length], ['Resolvidas', before.findings.filter(f => !now.has(key(f))).length]]).map(([k, v]) => <div className="stat" key={k}>
                            <small>
                                {k}
                            </small>
                            <strong>
                                {v}
                            </strong>
                        </div>)}
                    </div>
                    {!generation && detail.analysisScope === 'datas-afetadas' && <p className="muted">
                        Comparação recalculada apenas para as datas afetadas ({(detail.affectedDays ?? []).join(', ')}). As aulas dessas datas são avaliadas em conjunto, incluindo conflitos com outras UCs e turnos.
                    </p>}
                    <table>
                        <thead>
                            <tr>
                                <th>Critério</th>
                                <th>Antes</th>
                                <th>Depois</th>
                                <th>Δ p.p.</th>
                            </tr>
                        </thead>
                        <tbody>
                            {after.metrics.map(m => {
                                const b = before.metrics.find(x => x.code === m.code);
                                const delta = b?.rate == null || m.rate == null ? null : m.rate - b.rate;
                                return <tr key={m.code}>
                                    <td>
                                        {labels[m.code] ?? m.code}
                                    </td>
                                    <td>{b?.violations}/{b?.evaluated}</td>
                                    <td>{m.violations}/{m.evaluated}</td>
                                    <td className={delta === null ? '' : delta > 0 ? 'bad' : delta < 0 ? 'good' : ''}>
                                        {delta === null ? 'N/D' : delta.toFixed(2)}
                                    </td>
                                </tr>;
                            })}
                        </tbody>
                    </table>
                    {generation && generation.unresolved > 0 && <div className="row">
                        <span className="bad">{generation.unresolved} aulas mantidas sem nova solução.</span>
                        <Link prefetch={false} href={'/horarios?schedule=' + sid + '&unresolved=1'}>Ver aulas</Link>
                    </div>}
                    <details>
                        <summary>Novas violações ({after.findings.filter(f => !old.has(key(f))).length})</summary>
                        {after.findings.filter(f => !old.has(key(f))).slice(0, PAGE_SIZE).map((f, i) => <p key={i}>{labels[f.code] ?? f.code} · {f.description}</p>)}
                    </details>
                </>;
            })()}
        </section>}
        {selected && !calendar && <p className="notice"><Link prefetch={false} href={'/importar?schedule=' + sid}>Definir calendário antes de alterar o horário</Link>.</p>}
        {selected && <section className="panel">
            <div className="pagehead">
                <h2>{selected.shift.course.name} · {selected.shift.name}</h2>
                <Link prefetch={false} href={href({ lesson: '' })}>Fechar</Link>
            </div>
            <p>{date(selected.startTime)} · {time(selected.startTime)}–{time(selected.endTime)} · {selected.firstSemester != null ? `${selected.firstSemester === 1 ? 1 : 2}.º semestre · ` : ''}{enrolled(selected)} inscritos · {selected.room?.name ?? selected.sourceRoom ?? 'Sem sala'}</p>
            {mode === 'alocacao' ? <>
                <h2>Salas disponíveis</h2>
                {noRoom(selected) ? <p>Não necessita de sala.</p> : eligible.length === 0 ? <p>Sem salas elegíveis.</p> : <>
                    <table>
                        <tbody>
                            {eligible.slice((roomPage - 1) * PAGE_SIZE, roomPage * PAGE_SIZE).map(r => <tr key={r.id}>
                                <td>
                                    {r.name}
                                </td>
                                <td>{r.capacity} lugares</td>
                                <td>
                                    <form action={changeAction}>
                                        {hidden('Sala')}
                                        <input type="hidden" name="value" value={r.id} />
                                        <PendingButton>Atribuir</PendingButton>
                                    </form>
                                </td>
                            </tr>)}
                        </tbody>
                    </table>
                    <div className="pagination">
                        {roomPage > 1 && <Link prefetch={false} href={href({ roomPage: String(roomPage - 1) })}>← Anterior</Link>}
                        <span>{roomPage} / {roomPages}</span>
                        {roomPage < roomPages && <Link prefetch={false} href={href({ roomPage: String(roomPage + 1) })}>Seguinte →</Link>}
                    </div>
                </>}
            </> : <>
                <div className="row">
                    <Link prefetch={false} href={'/alocacao?schedule=' + sid + '&lesson=' + selected.id}>Alterar sala</Link>
                    {mode === 'horarios' && <Link className="primary" prefetch={false} href={'/simulacoes?schedule=' + sid + '&lesson=' + selected.id}>Alterar aula</Link>}
                </div>
                {mode === 'mudancas' && <div className="editgrid">
                    <section>
                        <h2>Mover aula</h2>
                        <form action={changeAction} className="stack">
                            {hidden('Horário')}
                            <label>Data<input name="value" type="date" defaultValue={date(selected.startTime)} required /></label>
                            <label>Início<input name="extra" type="time" min="08:00" max="22:00" step="1800" defaultValue={time(selected.startTime)} required /></label>
                            <small>Duração: {(+selected.endTime - +selected.startTime) / 60000} min</small>
                            <PendingButton>Guardar alteração</PendingButton>
                        </form>
                    </section>
                    <section>
                        <h2>Desdobrar aula</h2>
                        <SplitForm key={selected.id} schedule={sid} lesson={selected.id} students={enrolled(selected)} day={date(selected.startTime)} time={time(selected.startTime)} />
                    </section>
                    <section>
                        <h2>Inscritos</h2>
                        <form action={changeAction} className="stack">
                            {hidden('Inscritos')}
                            <label>Número de inscritos<input type="number" name="value" min="0" max="10000" defaultValue={enrolled(selected)} required /></label>
                            <PendingButton>Guardar alteração</PendingButton>
                        </form>
                    </section>
                </div>}
            </>}
        </section>}
        {['horarios', 'alocacao', 'mudancas'].includes(mode) && query.new !== '1' && <section className="panel">
            <div className="pagehead">
                <h2>
                    {query.unresolved === '1' ? 'Aulas sem nova solução' : 'Aulas'}
                    <small>({count.toLocaleString('pt-PT')})</small>
                </h2>
                {query.unresolved === '1' && <Link prefetch={false} href={base + '?schedule=' + sid}>Ver todas</Link>}
            </div>
            <Form action={base} prefetch={false}>
                <input type="hidden" name="schedule" value={sid} />
                {query.unresolved === '1' && <input type="hidden" name="unresolved" value="1" />}
                <input aria-label="Pesquisar aulas" name="q" placeholder="UC, turno, turma ou sala" defaultValue={query.q} />
                <input aria-label="Data da aula" name="day" type="date" defaultValue={query.day} />
                <button>Pesquisar</button>
                {(query.q || query.day) && <Link prefetch={false} href={base + '?schedule=' + sid}>Limpar</Link>}
            </Form>
            {!count ? <p>Sem resultados.</p> : <>
                <table>
                    <thead>
                        <tr>
                            <th>Data e hora</th>
                            <th>UC / turno</th>
                            <th>Turma / inscritos</th>
                            <th>Sala</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        {lessons.map(l => <tr key={l.id}>
                            <td>
                                {date(l.startTime)}
                                <br />
                                <strong>{time(l.startTime)}–{time(l.endTime)}</strong>
                            </td>
                            <td>
                                {l.shift.course.name}
                                <br />
                                <small>
                                    {l.shift.name}
                                    {l.firstSemester != null ? ` · ${l.firstSemester === 1 ? 1 : 2}.º semestre` : ''}
                                </small>
                            </td>
                            <td>{displayGroup(l.groups)} / {enrolled(l)}</td>
                            <td>
                                {l.room?.name ?? l.sourceRoom ?? '—'}
                            </td>
                            <td>
                                <Link prefetch={false} href={href({ lesson: l.id, impact: '', roomPage: '1' })}>
                                    {mode === 'mudancas' ? 'Alterar' : 'Selecionar'}
                                </Link>
                            </td>
                        </tr>)}
                    </tbody>
                </table>
                {pager(page, Math.ceil(count / PAGE_SIZE) || 1)}
            </>}
        </section>}
    </>;
}
