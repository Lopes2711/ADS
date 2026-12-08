# ADS · Gestão de horários académicos

Projeto de Arquitetura e Desenho de Software. Desenvolvimento dos requisitos **R2, R4 e R8** sobre o repositório inicial ADS (`ADS-main.zip`), mantendo Next.js, React, TypeScript, Prisma e SQLite. Implementação local de caráter académico, sem autenticação efetiva ou publicação automática de horários.

## Instalação e execução

Requisitos: Node.js 22.16 ou superior, npm, Git. Python 3 é necessário para atualizar bases existentes, regenerar dados e executar a verificação independente SQLite. Execute no diretório que contém `package.json`:

```bash
npm ci
npm run setup:data
npm run dev
```

Abra http://localhost:3000. O primeiro comando instala as dependências originais do projeto; `setup:data` gera o cliente Prisma, cria/atualiza o esquema SQLite e importa os dados preparados. O ficheiro `data/prepared.json` acompanha o projeto, pelo que não é necessário Python para o arranque normal. A importação recusa uma base que já contenha horários. Não elimine uma base existente sem cópia de segurança. A base local é `prisma/dev.db`; não deve ser publicada no GitHub.

Para regenerar os dados a partir dos CSV fornecidos:

```bash
npm run prepare:data
npm run audit
npm test
npm run test:sqlite
```

O script de preparação lê CSV com separador `;` e BOM UTF-8. O resultado normalizado é importado com Prisma em transação. Não há carregamento arbitrário de novos CSV pelo navegador: a transformação inicial é disponibilizada como comando reproduzível. A página Dados apresenta o relatório da importação.

## Como demonstrar as funcionalidades

1. **R2** – Abra Horários; pesquise por UC, turno, turma, sala ou data. A listagem apresenta 10 aulas por página. Em Regras e violações, selecione Avaliar horário para consultar as violações; altere o limite de 180 para 240 minutos e volte a avaliar.
2. **R4** – Abra Alocação de salas, selecione uma aula e confirme uma sala elegível. A operação guarda uma versão e apresenta o impacto.
3. **Geração** – Em Horários, selecione a referência e Novo horário. Indique nome, ano letivo de início (igual ou diferente) e modo. Gerar e guardar cria uma versão para todas as ocorrências da referência, sem limite semanal. As datas são deslocadas por semanas inteiras, preservando o dia da semana. O sistema tenta propor horas e salas, conserva durações e mantém as aulas sem solução identificadas no impacto.
4. **R8** – Abra Alterações ou selecione uma aula em Horários e escolha Alterar aula. Mova uma ocorrência para qualquer data (sábado incluído) e hora numa grelha de 30 minutos, preservando a duração; altere inscritos ou desdobre apenas essa ocorrência em dois grupos. O grupo B pode manter o bloco original ou escolher outro. O sistema tenta sugerir uma sala distinta e guarda uma versão independente. É possível selecioná-la posteriormente e continuar as alterações.

## Estrutura

```text
src/app/                 Páginas e Server Actions Next.js
src/components/          Interface e navegação
src/lib/domain.ts        Motor puro de regras, elegibilidade e plano de desdobramento
src/lib/project.ts       Consulta, transações, cópia de versões e avaliação de impacto
src/lib/prisma.ts        Cliente de persistência
prisma/schema.prisma     Modelo relacional
prisma/migrations/       Migrações SQL (inclui evolução do modelo original)
data/                    CSV de origem e transformação preparada
scripts/                 Preparação, importação, auditoria e verificação SQLite
tests/                   Testes unitários Node.js
 docs/                   Relatório, UML, BPMN, resultados e rastreabilidade
.github/workflows/       CI proposta para testes e build
```

## Documentação técnica e artefactos

- [Relatório de projeto](docs/relatorio.md)
- [Diagramas UML e arquitetura](docs/uml.md) – Mermaid, visível no GitHub.
- [Processo BPMN de simulação](docs/simulacao.bpmn) – abrir em Camunda Modeler ou bpmn.io.
- [Relatório de importação](docs/import-report.json)
- [Resultados da auditoria real](docs/audit-results.json)
- [Testes unitários executados](docs/test-results.txt)
- [Plano de validação e entrega](docs/validacao.md)

## Estado da validação

Foram executados os testes unitários, a auditoria dos 26 003 registos normalizados e a verificação independente das cinco migrações e das chaves estrangeiras em SQLite. A instalação npm não pôde ser concluída no ambiente de desenvolvimento desta entrega, por falha DNS de acesso ao registry.npmjs.org. Por isso, o build Next.js, a geração do cliente Prisma, a importação através do Prisma e os fluxos completos no browser **ainda têm de ser validados** na máquina do grupo. Os testes unitários não equivalem a testes da integração web/Prisma. O código e os dados foram preparados para essa execução; as versões de dependências foram mantidas a partir do ZIP original.

## GitHub

Extraia o ZIP para uma pasta de trabalho, faça uma cópia/commit do estado atual do vosso repositório e copie os ficheiros desta entrega para uma branch de desenvolvimento. Reveja as alterações e os direitos de divulgação dos dados de origem antes de publicar os CSV.

```bash
git switch -c feature/r2-r4-r8
git add .
git commit -m "Implementa regras, alocação de salas e simulação de horários"
git push -u origin feature/r2-r4-r8
```

Abra um pull request e execute a validação descrita em `docs/validacao.md`. Não foram efetuados commits ou uploads diretamente no vosso GitHub.

## Revisão de usabilidade e desempenho

Esta versão mantém a exclusão de professores. A página Alterações utiliza a rota `/simulacoes`; `/mudancas` redireciona para a mesma página. O antigo `/gerar` redireciona para Novo horário em Horários. Não existe separador de geração autónomo.

Se já utiliza a versão sem professores, não altere nem volte a importar a base de dados: o modelo Prisma é o mesmo. Pare o servidor, aplique o patch e reinicie. Para a instalação inicial use `npm ci` e `npm run setup:data`. Se ainda utiliza a versão anterior com professores, migre primeiro para a versão sem professores com `npm run upgrade:db`.

- Consultas paginadas com 10 resultados; apenas os metadados dos horários são lidos para o seletor. As sugestões de salas consultam as ocupações relevantes do dia. A auditoria integral exige ação explícita e usa cache por versão e política; o relatório de impacto só é lido quando solicitado ou após uma gravação.
- Na alteração ad hoc, as linhas inalteradas são copiadas diretamente em SQLite por `INSERT ... SELECT`. São persistidas as métricas antes/depois e as incidências introduzidas/resolvidas, em vez de duplicar todas as incidências antigas. O horário original continua imutável.
- A geração integral adapta as datas por semanas inteiras e procura horas/salas na referência. Não cria currículo novo nem ajusta feriados, períodos letivos oficiais ou disponibilidade desconhecida; os dados reais não cobrem necessariamente todo um calendário académico. As propostas sem solução permanecem no horário para revisão. Não garante solução global ótima.
- Para reproduzir a geração de um ano completo: `node --experimental-strip-types scripts/benchmark-full.mjs 2026`. O relatório `docs/generation-full-benchmark.json` contém o teste isolado com 26 003 aulas. O tempo não inclui persistência nem navegador.
- A geração e avaliação de uma versão inteira continuam a ser operações demoradas explícitas, com estado pendente no botão; a navegação não as executa. Não existe trabalhador em segundo plano.
- Execute `npm test`, `npm run test:sqlite` e `npm run build`. A instalação completa das dependências e o build integrado continuam por validar; a verificação de domínio e SQLite foi executada.

Consulte `docs/revisao-ux.md` para detalhes e critérios de aceitação.
