# ADS · Gestão de horários académicos

Projeto de Arquitetura e Desenho de Software para os requisitos R2, R4 e R8. Next.js, React, TypeScript, Prisma e SQLite. A aplicação não utiliza professores.

## Instalação

Node.js 22.16 ou superior, npm e Python 3 (para transformação e migrações). Execute na pasta que contém `package.json`.

**Instalação nova:**

```bash
npm ci
npm run setup:db
npm run dev
```

Abra http://localhost:3000, entre em **Dados**, indique as quatro datas do calendário de origem e importe os CSV preparados. Em alternativa, `npm run setup:data` solicita as datas no terminal. `npm run setup:data -- --calendar tests/source-calendar.example.json` utiliza uma configuração exclusivamente de teste.

**Atualização de uma base existente:** pare o servidor, aplique o patch sobre a versão `ADS_Calendario_Academico` e execute:

```bash
npm run upgrade:db
npm run dev
```

O script de migração cria uma cópia de segurança, converte `Lesson.semester` em `Lesson.firstSemester` e gera novamente o Prisma Client. Não execute `prisma migrate reset`, não elimine `prisma/dev.db` e não reimporte uma base que já tem horários. Em caso de erro no Windows, execute `python -X utf8 scripts/upgrade-db.py` e `npx prisma generate` separadamente. Se necessário, limpe `.next` com o servidor parado.

## Utilização

1. **Dados:** importar o horário histórico, informando as datas reais. A coluna `Dia` do CSV é convertida em `Lesson.date`. A classificação `firstSemester` é 1 quando `Dia <= fim do primeiro semestre`, 0 nos restantes casos. Em horários históricos sem calendário, defina-o antes da geração. Pode corrigir o calendário de uma importação na própria página Dados; as versões anteriormente geradas mantêm o seu calendário e classificação.
2. **Horários:** escolher a referência, pesquisar aulas e consultar os resultados (10 por página, sem distinção de acentos). Para gerar, selecionar **Novo horário**, indicar nome, as quatro datas do destino e as interrupções. O seletor de anos oferece 2026/2027 e anos posteriores com datas indicativas editáveis; também pode definir datas manualmente. Os campos do destino não são copiados da referência. O novo horário pode ser do mesmo ano letivo ou de outro, com janelas diferentes. O algoritmo conserva todas as ocorrências, a duração, a UC, o curso, o turno e `firstSemester`, e procura blocos no semestre correspondente do novo calendário. Não copia as interrupções do horário de origem. Guarda a nova versão sem substituir a referência.
3. **Alocação de salas:** selecionar uma aula e uma sala elegível. Capacidade, requisitos de sala e disponibilidade são verificados.
4. **Regras e violações:** executar auditoria explicitamente, consultar as regras e alterar os parâmetros configuráveis. A navegação normal não avalia o horário inteiro.
5. **Alterações:** selecionar uma aula e mover o bloco, alterar sala ou inscritos, ou desdobrar no mesmo horário ou num horário diferente. A duração e o semestre são preservados. Cada alteração tem versão e comparação de impacto próprias.

Não são permitidos feriados nacionais ou de Lisboa, domingos, nem aulas ao sábado que terminem depois das 18h30. A geração prefere dias úteis. Interrupções específicas da UC substituem as do curso e gerais; as do curso substituem as gerais. Não se transferem aulas entre semestres. Se não existir bloco permitido, a geração falha sem perder aulas; se existir um bloco, mas a sala ou a qualidade não puderem ser resolvidas, a aula é assinalada para revisão. A solução é heurística, não necessariamente ótima.

## Estrutura

```text
src/app/                  Rotas e Server Actions
src/components/           Interface e formulários
src/lib/domain.ts         Motor puro de regras e geração
src/lib/project.ts        Transações e versões
src/lib/view.ts           Consultas paginadas e auditoria
prisma/                   Modelo e histórico de migrações
scripts/                  Importação, migração, auditoria, benchmark
 data/                    CSV originais e dados preparados
 tests/                   Testes Node.js
 docs/                    Relatório, UML, BPMN, evidências e validação
.github/workflows/        CI
```

## Testes

```bash
npm test
npm run test:sqlite
npm run benchmark:academic -- 2026
npm run benchmark:academic -- 2027
npm run build
```

Para preparar novamente os CSV: `npm run prepare:data`. O CSV original permanece intacto; a coluna binária é acrescentada no modelo de dados durante a importação, após conhecer a data indicada pelo utilizador. Os benchmarks são executados em memória e não guardam horários na base local. Para criar versões persistentes, utilizar a interface.

## Documentação

- [Relatório técnico](docs/relatorio.md)
- [Calendário académico e semestres](docs/calendario-academico.md)
- [Diagramas UML](docs/uml.md)
- [BPMN de simulação](docs/simulacao.bpmn)
- [Plano de validação](docs/validacao.md)
- [Importação](docs/import-report.json)
- [Auditoria](docs/audit-results.json)
- [Resultados dos testes atuais](docs/test-results.txt)
- [Benchmark 2026/2027](docs/generation-2026.json) e [2027/2028](docs/generation-2027.json)

O motor, a migração SQLite e o patch foram testados. A instalação integral das dependências e o build Next.js continuam por confirmar; os testes de domínio não substituem a validação do navegador.

Antes de publicar no GitHub, reveja as alterações e os direitos de distribuição dos CSV. Não publique a base `dev.db`, cópias de segurança, `node_modules`, `.next` ou credenciais.
