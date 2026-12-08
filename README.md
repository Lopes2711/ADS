# ADS — Gestão de Horários do ISCTE

Aplicação web para a UC **Arquitetura e Desenho de Software** (Projeto 1). Implementa os pontos **2**, **4** e **8** do enunciado:

| Ponto | O que faz | Onde |
|---|---|---|
| **2** | Transforma os CSV num modelo relacional (SQLite), valida o horário contra regras configuráveis e mostra as violações | `/importar`, `/regras`, `/horarios` |
| **4** | Sugere salas para as aulas, segundo inscritos, característica pedida e disponibilidade | `/alocacao` |
| **8** | Simula mudanças ad hoc (desdobrar turno, trocar docente), mostra o impacto de cada uma e guarda-as como cenário | `/mudancas` |

**Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Prisma 5 + SQLite, Server Actions.

---

## Arranque rápido

**Pré-requisitos:** Node.js 20 ou superior, npm e Git.

```bash
git clone https://github.com/Lopes2711/ADS.git
cd ADS
npm install
cp .env.example .env     # DATABASE_URL="file:./dev.db"
npm run setup            # cria a base de dados e importa os CSV da pasta data/
npm run dev              # http://localhost:3000
```

Os ficheiros de exemplo estão em **`data/`** (`HorarioDeExemplo.csv` e `ClassroomsCatalog.csv`). `npm run setup` aplica as migrações e importa-os, avaliando logo as regras. Também podes importar na aplicação, em **/importar**: com o botão dos ficheiros de exemplo ou carregando outros CSV com o mesmo formato. A importação **substitui** UCs, turnos, salas, aulas e horários existentes, e mantém as regras e os utilizadores.

Só queres ver a aplicação com poucos dados? `npm run seed` cria um conjunto de demonstração pequeno, com docentes.

## Scripts

| Comando | Descrição |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm run start` | Build e execução de produção |
| `npm run lint` | ESLint |
| `npm run setup` | Aplica as migrações e importa `data/` |
| `npm run import:csv [-- <horario.csv> <salas.csv>]` | Importa os CSV (por omissão, `data/`) |
| `npm run seed` | Dados de demonstração pequenos |
| `npm run verify:data [-- <horario.csv> <salas.csv>]` | Valida importação, regras, salas e simulação **sem base de dados** |
| `npm test` | Todos os testes do núcleo (`test:rules` e `test:scenarios`) |
| `npm run typecheck` | Verificação de tipos (TypeScript) |
| `npx prisma studio` | Interface gráfica da base de dados |
| `npx prisma migrate dev` | Aplica migrações pendentes |

## Arquitetura

O núcleo é feito de **funções puras**, sem acesso à base de dados. Recebem listas de aulas em memória (`LessonRecord[]`) e devolvem resultados. Por isso são rápidas (26 mil aulas em ~0,1 s), fáceis de testar, e a base de dados fica só para persistência.

```
src/lib/
├── csv.ts                    parser CSV (BOM, CRLF, aspas)
├── importer/
│   ├── normalize.ts          CSV → modelo (pura)
│   └── persist.ts            grava o modelo na BD (Prisma)
├── timetable/                ← núcleo, sem Prisma
│   ├── types.ts              LessonRecord, RuleDefinition, relatórios
│   ├── rules.ts              REGISTO DE REGRAS
│   ├── engine.ts             avaliação de um horário
│   ├── overlaps.ts           deteção de sobreposições em O(n log n)
│   ├── roomAllocation.ts     sugestão de salas (ponto 4)
│   └── scenario.ts           mudanças ad hoc e impacto (ponto 8)
├── ruleEngine.ts             liga o motor à BD (carrega aulas, grava violações)
└── scheduleData.ts           horário principal e salas
src/app/actions.ts            Server Actions (importar, editar regras, sugerir salas, simular, guardar cenário)
data/                         CSV de exemplo (horário e catálogo de salas)
scripts/                      importação, validação sem BD e testes
```

### Ponto 2 — Regras evolutivas

As regras vivem no registo `src/lib/timetable/rules.ts`. **Para acrescentar uma regra, acrescenta um objeto à lista `RULES`.** Na primeira avaliação a regra é criada na tabela `Rule`, onde fica editável, sem mexer no código, na página **/regras**:

- `isActive` — ativar ou desativar;
- `severity` — `ERRO` ou `AVISO`;
- `weight` — peso na penalização do horário (menor penalização = melhor horário);
- `parameters` — JSON (por exemplo `{"maxDurationMinutes": 180, "maxGapMinutes": 0}`).

| Código | Regra | Severidade |
|---|---|---|
| `MAX_3H_CONSECUTIVAS` | Aulas seguidas da mesma UC e turma, no mesmo dia, com duração total acima do limite (3 h) | Erro |
| `PROFESSOR_OVERLAP` | Docente com duas aulas em simultâneo | Erro |
| `SHIFT_OVERLAP` | Turno com aulas sobrepostas | Erro |
| `ROOM_OVERLAP` | Sala atribuída a duas aulas em simultâneo | Erro |
| `ROOM_CAPACITY` | Lotação da sala inferior aos inscritos | Erro |
| `TURMA_OVERLAP` | Aulas de turnos diferentes da mesma turma em simultâneo | Aviso |
| `ROOM_TYPE` | Sala sem a característica pedida pela aula | Aviso |
| `MISSING_ROOM` | Aula que precisa de sala e não a tem | Aviso |

### Ponto 4 — Sugestão de salas

Restrições obrigatórias: lotação ≥ inscritos, sala com a característica pedida e sala livre no intervalo da aula. Critérios de qualidade, com pesos configuráveis em `DEFAULT_WEIGHTS` (podem ser calibrados com AHP): menor desperdício de lugares, evitar salas com muitas características e manter a mesma sala para o mesmo turno.

O algoritmo é uma heurística gananciosa que trata primeiro as aulas com menos salas possíveis. Há dois modos: só aulas **sem sala**, ou **re-planear** todas.

### Ponto 8 — Mudanças ad hoc e cenários

As mudanças são aplicadas **em memória** a uma cópia do horário. Depois de cada mudança o horário é reavaliado, e o impacto é a diferença de violações face ao estado anterior (por regra, introduzidas e resolvidas, e variação da penalização). O horário principal só muda se o utilizador **guardar como cenário**, que cria um novo `Schedule` com as aulas e os turnos resultantes (desdobramentos criam turnos filhos com `parentShiftId`).

## Modelo de dados (Prisma)

`Schedule` → `Lesson` → `Shift` → `Course`; `Lesson` → `Room` ↔ `RoomFeature`; `Lesson` → `Professor`; `Rule` e `Violation` (por `scheduleId`). O `Shift` guarda `enrolledStudents`, `roomTypeReq`, `needsRoom`, `classGroup` (turma) e `parentShiftId` (desdobramentos).

## Notas sobre os dados de exemplo

- Os CSV estão em `data/` (formato: separador `;`, UTF-8).
- O CSV do horário **não tem docentes**; as regras de docente só atuam depois de atribuir docentes (pontos de mudança ad hoc).
- A lotação do CSV do horário difere da capacidade do catálogo em cerca de metade das linhas; a aplicação usa a capacidade do **catálogo**.
- Linhas sem data são ignoradas, e salas que só aparecem no horário (por exemplo `0S08`) são criadas a partir dele.
- Quando as aulas de um turno pedem características diferentes, guarda-se a mais frequente.

## Trabalho em equipa

Usamos o Trello para gerir tarefas. Cada alteração deve ir numa **branch** própria (`feat/...`) e ser integrada por pull request.
