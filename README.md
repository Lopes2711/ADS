# Gestão de Horários — ISCTE

Aplicação académica para os requisitos **R2, R4 e R8** do Projeto 1.

## Funcionalidades

- **R2 — Horários:** consultar e pesquisar aulas, validar regras configuráveis e identificar as violações encontradas.
- **R4 — Salas:** sugerir e atribuir salas que respeitem capacidade, características exigidas e disponibilidade no horário selecionado.
- **R8 — Alterações:** alterar inscritos, data/hora ou docente de um turno e desdobrar turnos. Cada operação cria uma nova versão sem alterar a versão de origem e avalia o impacto nas datas afetadas.
- **Criar horários:** gerar uma nova versão completa a partir de um horário existente.
- **Comparar versões:** selecionar duas versões e comparar lado a lado os mesmos indicadores, as diferenças em pontos percentuais e o melhor resultado por critério.

A comparação não calcula uma pontuação global, porque não foram definidos pesos para compensar a melhoria de uma regra com a pioria de outra. O horário de origem não tem docentes atribuídos; estes podem ser introduzidos na área **Alterações**, ficando os conflitos de docentes ativos a partir daí.

## Executar localmente

Requisitos: Node.js 22.16 ou superior, npm e Python 3.

```bash
npm ci
npm run setup:db
npm run dev
```

Abrir http://localhost:3000. Na primeira utilização, importar os dados e configurar o calendário académico no ecrã de configuração inicial.

Ao atualizar uma base de dados existente, `npm run setup:db` cria uma cópia de segurança e aplica as migrações sem reimportar os CSV.

## Executar com Docker

Com Docker e Docker Compose instalados, construir a imagem e iniciar a aplicação:

```bash
docker compose up --build
```

Abrir http://localhost:3000. Na primeira utilização, importar os dados e configurar o calendário académico no ecrã de configuração inicial, tal como na execução local.

A base de dados SQLite fica num volume Docker persistente e mantém-se ao recriar o contentor. Para parar a aplicação:

```bash
docker compose down
```

Para apagar também a base de dados e todos os dados guardados, executar `docker compose down --volumes`.

## Limpar versões de simulação anteriores

A limpeza preserva todos os horários marcados como principais/originais (`isMain = true`) e remove as restantes versões, incluindo versões antigas sem relação `parentId`, respetivas alterações e turnos desdobrados que fiquem sem aulas. Primeiro executa uma simulação:

```bash
npm run cleanup:derived
```

Para aplicar a limpeza, depois de confirmar a lista apresentada:

```bash
npm run cleanup:derived -- --apply
```

É criada uma cópia de segurança SQLite antes da remoção. A limpeza não é executada automaticamente durante a instalação.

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
  features/workspace/           Horários, salas e alterações
  features/comparison/          Comparação entre versões
  components/                   Componentes partilhados
  domain/scheduling/            Regras e operações de horários
  application/                  Serviços e contratos
  infrastructure/persistence/  Persistência SQLite/Prisma
scripts/                         Preparação, importação, migração e limpeza
data/                            CSV e dados preparados
tests/                           Testes automatizados
docs/                            Resultados JSON e modelo BPMN
prisma/                          Modelo e migrações da base de dados
```

## Diagramas

Os diagramas UML e BPMN do projeto estão disponíveis na pasta [docs/](docs/), em formatos fonte para edição.
