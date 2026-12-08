# Validação e rastreabilidade dos requisitos

## Testes executados nesta entrega

- Testes unitários de duração consecutiva, mudança de limite, regras desligadas, gravidade, adjacência, conflito de turno, conflito de turmas, elegibilidade de sala, ausência de requisito, falta de informação, isolamento lógico e desdobramento.
- Auditoria real da preparação dos dois CSV e cálculo das métricas do motor puro.
- Aplicação das sete migrações SQL numa instância SQLite em memória, inserção dos 26 003 registos normalizados e 131 salas, verificação de chaves estrangeiras.
- Verificação de sintaxe TS/TSX através do transpileModule do TypeScript global. Não substitui a verificação integral de tipos com as dependências instaladas.

## Matriz de rastreabilidade

| Requisito | Artefacto | Evidência disponível | Validação de integração necessária |
|---|---|---|---|
| R2, transformação | prepare-data.py, import-data.mjs, schema.prisma | Relatório e teste SQLite | Importação Prisma e contagens na interface |
| R2, consulta/atualização | Workspace, project.ts, actions.ts | Código e diagramas | Pesquisa, paginação, alteração e persistência |
| R2, regras e evolução | domain.ts, Rule, página Regras | Testes unitários e auditoria real | Configurar 180→240 min e consultar a versão |
| R4, capacidade/tipo/disponibilidade | suggestions, página Salas | Testes unitários | Selecionar aula, validar ranking e confirmar sala |
| R8, desdobramento | splitOccurrence, change, ScheduleChange | Testes de plano puro e preservação de inscritos | Transação Prisma e cópia da versão com alteração da ocorrência selecionada |
| R8, alterações e impacto | change, evaluate, métricas e snapshots | Teste de conflito de turno | Alterar horas e simular sobreposição |
| Documentação | README, UML, BPMN | Artefactos incluídos | Rever e publicar no repositório do grupo |

## Plano de aceitação a executar pelo grupo

| ID | Passo | Resultado esperado |
|---|---|---|
| A01 | npm ci; npm run setup:data | Instalação e base criada sem erro; 26 003 aulas e 131 salas |
| A02 | npm run build | Build Next.js concluído; zero erros de tipos |
| A03 | npm run dev; abrir todas as páginas | Páginas acessíveis; pesquisa e paginação funcionais |
| A04 | Regras: alterar 180 para 240 | Contagem da regra de duração não aumenta; nova política persistida |
| A05 | Selecionar aula com 45 alunos e sala normal exigida | Nenhuma sala sugerida tem menos de 45 lugares, tipo incompatível ou ocupação sobreposta conhecida |
| A06 | Simular a atribuição de uma sala elegível | Novo horário aparece no seletor; original preservado; impacto individual disponível |
| A07 | Desdobrar aula, indicando grupo A e bloco de B | Só a aula selecionada é repartida; inscritos preservados; B recebe sala elegível se existir |
| A08 | Alterar hora de uma aula para sobrepor outra do mesmo turno | Nova violação SHIFT_OVERLAP |
| A09 | Mudar aula para hora fora dos blocos de 30 minutos | Operação rejeitada; nenhum cenário parcial |
| A10 | Aplicar duas alterações consecutivas | Cada cenário contém o seu próprio antes/depois; versão pai acessível |
| A11 | Reabrir aplicação / reiniciar servidor | Cenários e regras mantêm-se na base |
| A12 | Abrir /simulacoes e /mudancas | Nova rota acessível e redirecionamento da antiga |

A validação integrada A01–A12 **não foi executada neste ambiente**, porque o acesso ao registry.npmjs.org falhou na resolução DNS. A existência de código e testes de domínio não prova que o build ou a integração Prisma/Next funcionem. A CI proposta repete os testes e o build assim que o grupo publicar os artefactos e as dependências estiverem disponíveis.

## Demonstração oral recomendada

Mostrar primeiro a estrutura do Prisma e a transformação dos CSV; depois executar a regra das três horas e explicar como muda a política. Selecionar uma aula sem sala, justificar a filtragem pela capacidade e características e simular a atribuição. Finalmente, desdobrar um turno e mostrar o impacto, incluindo uma alteração que crie um conflito de turno. Explicar explicitamente os registos desconhecidos.

## Entrega no GitHub

Publicar código, schema, migrações, scripts, testes, documentação Markdown, UML, BPMN e relatórios de auditoria. Antes de publicar os CSV e os dados derivados, confirmar autorização de distribuição com o docente; se não for permitida, retirar esses ficheiros do commit e fornecer instruções de colocação local. Não publicar dev.db, node_modules, .next nem credenciais.

## Aceitação da revisão final

| ID | Passo | Resultado esperado |
|---|---|---|
| A13 | Horários → Novo horário, mesmo ano | Todas as ocorrências preservadas e versão nomeada guardada |
| A14 | Gerar para 2026/2027 a partir de 2022/2023 | Aulas no semestre equivalente do calendário escolhido, durações preservadas |
| A15 | Alterações → mover uma aula para sábado 14:30 | A duração é preservada e a versão anterior não muda |
| A16 | Desdobrar uma aula no mesmo horário | Duas ocorrências distintas, conservação dos inscritos, sala de B elegível ou ausência explícita |
| A17 | Desdobrar outra aula e escolher outra data/hora | Só a ocorrência selecionada é repartida |
| A18 | Pesquisar e paginar Horários, Alterações e Alocação | Máximo de 10 linhas por página; sem avaliação integral automática |
| A19 | Reabrir um horário guardado e realizar nova alteração | Versões e impactos independentes permanecem disponíveis |

Os testes atuais incluem geração para outro ano, preservação das durações, sábado e desdobramento simultâneo. Os resultados estão em `test-results.txt`. A geração real abrangendo as 26 003 aulas foi executada em memória. Os testes A01–A19 no navegador e a compilação integral continuam pendentes de dependências npm.

## Testes de calendário

Ver [calendário académico](calendario-academico.md), `test-results.txt`, `generation-2026.json` e `generation-2027.json`.


| A20 | Importar usando Dia igual ao fim do 1.º semestre e outro registo posterior | firstSemester = 1 e 0, respetivamente |
| A21 | Criar duas versões do mesmo ano letivo com datas e interrupções diferentes | Calendários independentes; o indicador de semestre é preservado |
| A22 | Gerar para 2026/2027 e 2027/2028 | Todas as ocorrências da referência preservadas; nenhuma fora do semestre ou calendário permitido |
| A23 | Migrar base antiga em Windows | Cópia de segurança, coluna firstSemester e leitura UTF-8 sem perda de aulas |
