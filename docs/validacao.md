# Validação e rastreabilidade dos requisitos

## Testes executados nesta entrega

- Testes unitários de duração consecutiva, mudança de limite, regras desligadas, gravidade, adjacência, conflito de docente e turno, conflito de turmas, elegibilidade de sala, ausência de requisito, falta de informação, isolamento lógico e desdobramento.
- Auditoria real da preparação dos dois CSV e cálculo das métricas do motor puro.
- Aplicação das quatro migrações SQL numa instância SQLite em memória, inserção dos 26 003 registos normalizados e 131 salas, verificação de chaves estrangeiras.
- Verificação de sintaxe TS/TSX através do transpileModule do TypeScript global. Não substitui a verificação integral de tipos com as dependências instaladas.

## Matriz de rastreabilidade

| Requisito | Artefacto | Evidência disponível | Validação de integração necessária |
|---|---|---|---|
| R2, transformação | prepare-data.py, import-data.mjs, schema.prisma | Relatório e teste SQLite | Importação Prisma e contagens na interface |
| R2, consulta/atualização | Workspace, project.ts, actions.ts | Código e diagramas | Pesquisa, paginação, alteração e persistência |
| R2, regras e evolução | domain.ts, Rule, página Regras | Testes unitários e auditoria real | Configurar 180→240 min e consultar a versão |
| R4, capacidade/tipo/disponibilidade | suggestions, página Salas | Testes unitários | Selecionar aula, validar ranking e confirmar sala |
| R8, desdobramento | planSplit, change, ScheduleChange | Testes de plano puro e preservação de inscritos | Transação Prisma e cópia de todas as ocorrências |
| R8, docente e impacto | change, evaluate, métricas e snapshots | Teste de conflito puro | Registar docentes fictícios e simular sobreposição |
| Documentação | README, UML, BPMN | Artefactos incluídos | Rever e publicar no repositório do grupo |

## Plano de aceitação a executar pelo grupo

| ID | Passo | Resultado esperado |
|---|---|---|
| A01 | npm ci; npm run setup:data | Instalação e base criada sem erro; 26 003 aulas e 131 salas |
| A02 | npm run build | Build Next.js concluído; zero erros de tipos |
| A03 | npm run dev; abrir todas as páginas | Páginas acessíveis; pesquisa e paginação funcionais |
| A04 | Regras: alterar 180 para 240 | Contagem da regra de duração não aumenta; nova política persistida |
| A05 | Selecionar aula com 45 alunos e sala normal exigida | Nenhuma sala sugerida tem menos de 45 lugares, tipo incompatível ou ocupação sobreposta conhecida |
| A06 | Simular a atribuição de uma sala elegível | Novo horário aparece em Simulações; original preservado; impacto individual disponível |
| A07 | Desdobrar turno válido, indicando grupo A e deslocamento | Todas as ocorrências do turno repartidas; total de inscritos preservado; B sem sala |
| A08 | Registar docente fictício; atribuir a duas aulas sobrepostas na mesma versão | Nova violação PROFESSOR_OVERLAP na segunda alteração |
| A09 | Mudar horário para fim anterior ao início | Operação rejeitada; nenhum cenário parcial |
| A10 | Aplicar duas alterações consecutivas | Cada cenário contém o seu próprio antes/depois; versão pai acessível |
| A11 | Reabrir aplicação / reiniciar servidor | Cenários, regras e docentes mantêm-se na base |
| A12 | Consultar docentes históricos sem atribuição | Não apresentar ausência de conflito como conformidade completa; cobertura zero inicial |

A validação integrada A01–A12 **não foi executada neste ambiente**, porque o acesso ao registry.npmjs.org falhou na resolução DNS. A existência de código e testes de domínio não prova que o build ou a integração Prisma/Next funcionem. A CI proposta repete os testes e o build assim que o grupo publicar os artefactos e as dependências estiverem disponíveis.

## Demonstração oral recomendada

Mostrar primeiro a estrutura do Prisma e a transformação dos CSV; depois executar a regra das três horas e explicar como muda a política. Selecionar uma aula sem sala, justificar a filtragem pela capacidade e características e simular a atribuição. Finalmente, desdobrar um turno e mostrar o impacto, incluindo uma alteração que crie um conflito de docente. Explicar explicitamente os registos desconhecidos e não afirmar que os dados fictícios de docentes são históricos.

## Entrega no GitHub

Publicar código, schema, migrações, scripts, testes, documentação Markdown, UML, BPMN e relatórios de auditoria. Antes de publicar os CSV e os dados derivados, confirmar autorização de distribuição com o docente; se não for permitida, retirar esses ficheiros do commit e fornecer instruções de colocação local. Não publicar dev.db, node_modules, .next nem credenciais.
