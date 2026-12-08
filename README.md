# Gestão de Horários — ISCTE

Aplicação académica para os requisitos **R2, R4 e R8** do Projeto 1.

## Funcionalidades

- **R2 — Horários:** consultar aulas, validar regras e identificar violações.
- **R4 — Salas:** sugerir e atribuir salas que respeitem capacidade, características e disponibilidade.
- **R8 — Alterações:** alterar inscritos, data/hora ou desdobrar um turno. Cada operação cria uma nova versão e avalia o impacto.
- **Comparação:** escolher duas versões e comparar lado a lado as métricas de qualidade, com diferenças em pontos percentuais e indicação do melhor resultado por critério.

A comparação não calcula uma pontuação global: não foram definidos pesos para compensar uma regra com outra. Os dados de origem também não incluem docentes, pelo que não é possível avaliar conflitos por professor.

## Executar localmente

Requisitos: Node.js 22.16 ou superior, npm e Python 3.

```bash
npm ci
npm run setup:db
npm run dev
```

Abrir http://localhost:3000. Na primeira utilização, importar os dados e configurar o calendário académico no ecrã inicial.

## Validar

```bash
npm run typecheck
npm run lint
npm test
npm run test:sqlite
npm run build
```

## Organização

```text
src/
  app/                          Rotas e Server Actions
  features/workspace/           Fluxos de horários, salas e alterações
  features/comparison/          Comparação entre versões
  components/                   Componentes partilhados
  domain/scheduling/            Regras e operações de horários
  application/                  Serviços e contratos
  infrastructure/persistence/  Persistência SQLite/Prisma
scripts/                         Preparação, importação e validação
data/                            CSV e dados preparados
tests/                           Testes automatizados
prisma/                          Modelo e configuração da base de dados
```
