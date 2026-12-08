# Arquitetura e diagramas UML

Os diagramas abaixo representam a implementação proposta nesta entrega. São notações Mermaid renderizáveis pelo GitHub; a sintaxe de componentes/casos de utilização é uma representação simplificada de UML.

## Componentes e dependências

```mermaid
flowchart TB
 U[Utilizador] --> UI[Next.js / React]
 UI --> ACT[Server Actions]
 UI --> SVC[Serviço de consulta]
 ACT --> SVC[Serviço de horários e alterações]
 SVC --> DOM[Motor de regras e alocação TypeScript]
 SVC --> ORM[Prisma Client]
 ORM --> DB[(SQLite)]
 CSV[CSV de apoio] --> ETL[Preparação Python]
 ETL --> JSON[Dados normalizados]
 JSON --> IMP[Importação Prisma]
 IMP --> DB
 DOM --> MET[Indicadores e incidências]
 MET --> UI
```

## Diagrama de classes de domínio

```mermaid
classDiagram
 class Schedule {
  +String id
  +String name
  +Boolean isMain
  +String parentId
 }
 class Course {
  +String id
  +String name
 }
 class Shift {
  +String id
  +String name
  +Int enrolledStudents
  +String parentShiftId
 }
 class Lesson {
  +String id
  +String sourceKey
  +DateTime startTime
  +DateTime endTime
  +Int enrolled
  +String requirement
  +String groups
 }
 class Room {
  +String id
  +String name
  +Int capacity
 }
 class RoomFeature {
  +String name
 }
 class Rule {
  +String code
  +Boolean isActive
  +String severity
  +String parameters
 }
 class ScheduleChange {
  +String kind
  +String detail
  +String beforeJson
  +String afterJson
  +String policyJson
 }
 Schedule "1" *-- "0..*" Lesson
 Schedule "1" *-- "0..*" ScheduleChange
 Course "1" -- "0..*" Shift
 Shift "1" -- "0..*" Lesson
 Shift "0..1" -- "0..*" Shift : parentShift
 Room "0..1" -- "0..*" Lesson
 Room "0..*" -- "0..*" RoomFeature
 Schedule ..> Schedule : parentId
 ScheduleChange ..> Rule : snapshot policy
```

`Schedule.parentId` é uma referência lógica nesta versão, não uma chave estrangeira. As cardinalidades de sala opcionais permitem dados desconhecidos e simulação. O modelo original inclui ainda User e Violation; não estão representados neste diagrama simplificado porque não são utilizados diretamente nos novos serviços.

## Casos de utilização (representação simplificada)

```mermaid
flowchart LR
 actor([Utilizador local])
 subgraph Sistema ADS
  r2a([Consultar horários e aulas])
  r2b([Configurar regras])
  r2c([Consultar violações])
  r4([Obter sugestões de salas])
  r8a([Simular alteração])
  r8b([Comparar impacto])
  r8c([Consultar versões])
 end
 actor --- r2a & r2b & r2c & r4 & r8a & r8b & r8c
 r4 -.->|consulta| r2a
 r8a -.->|inclui| r8b
```

## Sequência R2 – Consulta de violações

```mermaid
sequenceDiagram
 actor U as Utilizador
 participant W as Página de regras
 participant S as Serviço view
 participant P as Prisma / SQLite
 participant E as Motor de regras
 U->>W: Seleciona versão
 W->>S: view(scheduleId)
 S->>P: Consulta aulas, salas e regras
 P-->>S: Dados persistidos
 S->>E: evaluate(aulas, política)
 E-->>S: Incidências, métricas e cobertura
 S-->>W: Resultado
 W-->>U: Apresenta violações paginadas
```

## Sequência R4 – Sugestão e confirmação

```mermaid
sequenceDiagram
 actor U as Utilizador
 participant W as Interface
 participant S as Serviço
 participant E as Motor de elegibilidade
 participant P as Prisma / SQLite
 U->>W: Seleciona aula
 W->>S: Carrega versão
 S->>P: Consulta aulas e catálogo
 P-->>S: Dados
 W->>E: suggestions(aula, salas, aulas)
 E-->>W: Alternativas ordenadas
 W-->>U: Capacidade e salas disponíveis
 U->>W: Simular atribuição
 W->>S: change(Sala)
 S->>E: Revalida elegibilidade
 alt Sala elegível
  S->>P: Transação: cria versão e guarda impacto
  P-->>S: ID de cenário
  S-->>U: Comparação antes/depois
 else Sala não elegível
  S-->>U: Erro sem alteração parcial
 end
```

## Sequência R8 – Alteração ad hoc

```mermaid
sequenceDiagram
 actor U as Utilizador
 participant A as Server Action
 participant S as Serviço change
 participant P as Prisma / SQLite
 participant E as Motor de regras
 U->>A: Versão, aula, operação, parâmetros
 A->>S: change(...)
 S->>P: Inicia transação e lê versão
 S->>E: Avalia original
 E-->>S: Métricas antes
 S->>S: Valida e aplica alteração às cópias
 S->>P: Guarda cenário e ocorrências
 S->>E: Avalia cenário
 E-->>S: Métricas depois
 S->>P: Guarda ScheduleChange / commit
 P-->>A: Nova versão
 A-->>U: Impacto individual
 Note over S,P: Em erro, rollback; original preservado
```

## Atividades – Desdobramento

```mermaid
flowchart TD
 A([Selecionar aula]) --> B[Indicar inscritos A e bloco de B]
 B --> C{Ambos os grupos têm inscritos positivos?}
 C -->|Não| X[Rejeitar parâmetros]
 C -->|Sim| D[Copiar versão original]
 D --> E[Criar turnos filhos A e B]
 E --> F[Repartir inscritos da ocorrência selecionada]
 F --> G[Manter ou mover B e procurar sala elegível]
 G --> H[Reavaliar regras]
 H --> I[Guardar versão e impacto]
 I --> J([Consultar novas e resolvidas violações])
```

O ficheiro `simulacao.bpmn` descreve o processo de negócio de forma independente da arquitetura de software, usando BPMN 2.0 com representação gráfica.

## Atividades – Geração integral

```mermaid
flowchart TD
 A([Horários]) --> B[Novo horário]
 B --> C[Selecionar referência, nome, ano e modo]
 C --> D[Transpor datas por semanas inteiras]
 D --> E[Planear todas as ocorrências]
 E --> F[Avaliar regras e identificar aulas sem solução]
 F --> G[Guardar nova versão e impacto]
 G --> H([Consultar ou alterar horário guardado])
```

## Extensão do calendário académico

Consultar [modelo do calendário, interrupções e associação ao semestre](calendario-academico.md#modelo-uml-extensão).
