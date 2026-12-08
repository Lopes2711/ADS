# ADS · Gestão de horários académicos

Projeto de Arquitetura e Desenho de Software. Desenvolvimento dos requisitos **R2, R4 e R8** sobre o repositório inicial ADS (`ADS-main.zip`), mantendo Next.js, React, TypeScript, Prisma e SQLite. Implementação local de caráter académico, sem autenticação efetiva ou publicação automática de horários.

## Instalação e execução

Requisitos: Node.js 22.16 ou superior, npm, Git. Python 3 é necessário apenas para regenerar os dados e executar a verificação independente SQLite. Execute no diretório que contém `package.json`:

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

1. **R2** – Abra Horários; pesquise por UC, turno, turma, sala ou data. Selecione uma aula e visualize as violações. Na página Regras altere o limite de 180 para 240 minutos e volte a consultar os indicadores. As regras podem ser ativadas/desativadas e ter gravidade configurada. O cálculo é feito sobre os dados persistidos e a política ativa.
2. **R4** – Abra Salas, pesquise e selecione uma aula que necessite de sala. O sistema apresenta alternativas com capacidade, características e disponibilidade compatíveis. Selecione Simular atribuição; a aplicação guarda uma nova versão e apresenta o impacto.
3. **R8** – Abra Simulações, selecione uma aula e altere os inscritos, o horário, o docente ou desdobre o turno. O desdobramento produz dois turnos e copia todas as ocorrências do turno original; o grupo B é deslocado pelo número de dias escolhido e fica sem sala para posterior atribuição. O impacto apresenta incidências novas/resolvidas e métricas antes/depois. É possível selecionar o cenário criado e continuar as alterações ou voltar à versão anterior. O original nunca é alterado por estas operações.
4. **Docentes** – Os dois CSV entregues não identificam docentes. Registe manualmente docentes confirmados ou nomes fictícios claramente destinados a teste. Atribua um docente a duas aulas sobrepostas numa versão de teste para demonstrar a deteção de conflitos. Não confunda dados fictícios com dados históricos reais.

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

Foram executados os testes unitários, a auditoria dos 26 003 registos normalizados e a verificação independente das quatro migrações e das chaves estrangeiras em SQLite. A instalação npm não pôde ser concluída no ambiente de desenvolvimento desta entrega, por falha DNS de acesso ao registry.npmjs.org. Por isso, o build Next.js, a geração do cliente Prisma, a importação através do Prisma e os fluxos completos no browser **ainda têm de ser validados** na máquina do grupo. Os testes unitários não equivalem a testes da integração web/Prisma. O código e os dados foram preparados para essa execução; as versões de dependências foram mantidas a partir do ZIP original.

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

Para bases já preparadas, **não volte a executar `npm run setup:data`**. A revisão não altera o esquema nem exige novas dependências. Execute `npm run dev` ou, para uma avaliação mais representativa do desempenho, `npm run build` seguido de `npm start`.

- Navegação lateral, seleção persistente do cenário, pesquisa e paginação no servidor (25 aulas), estados de carregamento e botões protegidos contra duplo clique.
- O painel usa contagens; a auditoria global é calculada apenas em Regras e memorizada em memória para até seis combinações de versão/política. A consulta de uma aula avalia apenas os vizinhos temporais do dia.
- Gerar horário: escolha a versão, a data (dados históricos de 2022/2023) e 1, 5 ou 7 dias. Pode manter as horas ou procurar novas horas e salas. O algoritmo tenta primeiro a hora original, depois intervalos de 30 minutos entre 08:00 e 22:00, sem mudar o dia nem a duração. A versão original fica intacta. As aulas sem solução permanecem na alternativa, sinalizadas no relatório de impacto. Não há garantia de ótimo global.
- `node --experimental-strip-types scripts/benchmark-generation.mjs 2022-10-03 5` reproduz o teste do algoritmo com os CSV normalizados. O tempo apresentado é apenas o processamento em memória.
- A gravação de uma versão ainda copia as aulas do horário e realiza auditorias antes/depois; pode demorar. A aplicação apresenta estado de processamento, mas não possui um trabalhador assíncrono separado. Não foi possível validar o build integral nesta sessão por falta das dependências npm.

Consulte `docs/revisao-ux.md` para detalhes, limitações e plano de aceitação.
