# ADS — Gestão de horários académicos

Aplicação para consultar, validar, gerar e simular alterações a horários académicos.

## Executar localmente

Requisitos: Node.js 22.16 ou superior, npm e Python 3.

```bash
npm ci
npm run setup:db
npm run dev
```

Abrir http://localhost:3000. Na primeira utilização, importar os dados e definir o calendário académico.

## Funcionalidades

- Consulta e pesquisa de horários.
- Validação de regras e identificação de violações.
- Sugestão e atribuição de salas.
- Geração de novas versões de horários.
- Simulação de alterações e comparação de impacto.
- Importação de dados preparados a partir dos ficheiros do projeto.

## Organização

```text
src/
  app/                          Rotas, API e Server Actions
  features/workspace/           Interface dos fluxos principais
  components/                   Componentes partilhados
  domain/scheduling/             Regras e operações puras
  application/                   Serviços, contratos e portas
  infrastructure/persistence/   Adaptadores SQLite/Prisma
  infrastructure/composition.ts  Ponto de composição da aplicação
scripts/                         Importação, migração e validação
data/                            Dados de entrada e catálogos
tests/                           Testes automatizados
docs/                            Evidências e documentação
prisma/                          Modelo e migrações da base de dados
```

## Validar

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

A CI inclui ainda um benchmark de consulta e simulação sobre o horário de referência. O benchmark cria e remove uma versão temporária, mede o tempo e confirma que uma alteração ad hoc só avalia as datas afetadas.

As regras do domínio não devem importar Prisma, aceder a ficheiros nem depender de Next.js. O acesso persistente aos dados fica concentrado no adaptador Prisma, que pode ser substituído sem reescrever as regras de horários.
