# Projeto 1 — Gestão de Horários do ISCTE

**Unidade curricular:** Arquitetura e Desenho de Software  
**Sistema:** Aplicação de Gestão de Horários do ISCTE  
**Requisitos funcionais tratados:** R2, R4 e R8

---

## Resumo

Este projeto consiste numa aplicação web de apoio à consulta, validação e evolução de horários académicos. A solução permite consultar aulas, pesquisar ocorrências, verificar regras de funcionamento, identificar violações, sugerir e atribuir salas e simular alterações sem modificar o horário de origem. Inclui ainda a geração de novas versões completas e a comparação da qualidade entre duas versões.

A arquitetura foi organizada em camadas, separando a interface e os pontos de entrada, os serviços aplicacionais, a lógica de domínio e a persistência. Esta separação procura reduzir o acoplamento, tornar as regras de negócio testáveis sem dependência da interface ou da base de dados e facilitar a evolução do sistema.

## 1. Âmbito do sistema

### 1.1 Problema

A gestão de horários envolve um conjunto de entidades e restrições relacionadas: unidades curriculares, turnos, aulas, docentes, salas, capacidade, características físicas e calendário académico. Uma alteração aparentemente localizada pode afetar outras aulas, provocar conflitos de docentes ou salas e introduzir violações nas regras do horário.

O sistema desenvolvido procura apoiar estas tarefas através de uma representação persistente dos horários e de operações que verificam as respetivas consequências antes de disponibilizarem uma nova versão.

### 1.2 Objetivos

- Disponibilizar consulta e pesquisa das aulas de um horário.
- Verificar automaticamente regras de consistência e qualidade.
- Permitir configurar a ativação e gravidade das regras e parâmetros relevantes.
- Recomendar salas compatíveis com as necessidades de cada aula.
- Simular alterações e apresentar o respetivo impacto.
- Preservar a versão de origem e permitir comparar versões alternativas.

### 1.3 Requisitos abrangidos

| Requisito | Âmbito implementado |
|---|---|
| **R2 — Gestão e validação de horários** | Consulta e pesquisa de aulas; validação de regras; apresentação de incidências; configuração de regras. |
| **R4 — Sugestão e atribuição de salas** | Sugestões com base na capacidade, tipo, características necessárias e disponibilidade; validação da atribuição. |
| **R8 — Alterações ad hoc** | Alteração de data/hora, número de inscritos e docente; desdobramento de turno; criação de nova versão e avaliação do impacto. |

A aplicação inclui também operações de suporte: importação do horário de referência, configuração do calendário académico, geração de uma nova versão completa e comparação entre duas versões guardadas.

### 1.4 Limitações e pressupostos

- Os dados de origem utilizados não incluem a atribuição de docentes. Por esse motivo, a deteção de conflitos entre docentes só é efetiva depois de os nomes serem introduzidos na aplicação.
- O calendário académico tem de estar configurado para que as validações dependentes desse calendário e as simulações possam ser executadas.
- A comparação exige duas versões distintas e guardadas.
- A solução é um protótipo académico; não constitui, nesta versão, uma plataforma institucional multiutilizador com autenticação e controlo de permissões implementados.
- A aplicação utiliza o conjunto de regras configurado na base de dados. A qualidade avaliada depende, portanto, da ativação e parametrização dessas regras.

## 2. Arquitetura de software

### 2.1 Estilo arquitetural

Foi adotada uma **arquitetura em camadas**, com separação inspirada nos princípios de *Clean Architecture* e inversão de dependências. Não se trata de uma implementação integral de Clean Architecture, mas de uma organização em que o domínio não depende das tecnologias externas e a camada de persistência implementa um contrato definido pela aplicação.

As camadas principais são:

1. **Apresentação e entrada:** páginas e componentes Next.js/React, formulários e Server Actions. Recebem pedidos do utilizador, validam os dados de entrada e encaminham operações para os serviços.
2. **Aplicação:** `AdsService`, contratos de consulta e comandos e a interface `AdsRepository`. Coordena os casos de uso e define o limite entre a aplicação e a persistência.
3. **Domínio:** regras e operações de horários, concentradas sobretudo em `domain/scheduling/engine.ts`. Inclui avaliação de regras, elegibilidade de salas, movimentação e desdobramento de ocorrências e geração de horários.
4. **Infraestrutura:** implementação Prisma do repositório, acesso a SQLite, transações, migrações e scripts de importação e manutenção.

A composição concreta é feita em `src/infrastructure/composition.ts`, que instancia o repositório Prisma e o injeta no serviço aplicacional.

### 2.2 Justificação da arquitetura

A lógica de negócio de horários não deve estar dependente de componentes React, rotas HTTP ou detalhes do Prisma. Ao separar essas responsabilidades:

- as regras podem ser testadas diretamente;
- a interface pode ser alterada sem reescrever as regras;
- a persistência pode, em princípio, ser substituída mantendo o contrato do repositório;
- as transações e operações de base de dados permanecem concentradas na infraestrutura;
- os casos de uso são identificáveis e a sua responsabilidade é mais fácil de compreender.

Os testes arquiteturais verificam explicitamente que o domínio não importa Prisma, Next.js ou APIs de ficheiros, que a camada aplicacional não depende da infraestrutura e que os componentes de interface não acedem diretamente ao Prisma.

### 2.3 Tecnologias

| Tecnologia | Utilização |
|---|---|
| Next.js 16 e React 19 | Aplicação web, páginas e pontos de entrada no servidor. |
| TypeScript | Tipagem estática e organização do código. |
| Prisma | Mapeamento objeto-relacional e acesso à base de dados. |
| SQLite | Persistência local dos horários e respetivas versões. |
| Node.js | Execução da aplicação e scripts de teste/importação. |
| Python | Preparação, migração auxiliar, verificação e limpeza de dados SQLite. |
| Node Test Runner | Testes automatizados de domínio, integração e arquitetura. |

### 2.4 Organização do código

| Diretório | Responsabilidade |
|---|---|
| `src/app` | Rotas, páginas e Server Actions. |
| `src/features/workspace` | Interface de consulta, validação, salas e alterações. |
| `src/features/comparison` | Interface de comparação de versões. |
| `src/application` | Serviços, contratos e portas da aplicação. |
| `src/domain/scheduling` | Modelo comportamental e regras de negócio dos horários. |
| `src/infrastructure/persistence/prisma` | Repositório, consultas, comandos e transações Prisma. |
| `prisma` | Esquema de dados e migrações. |
| `scripts` | Importação, preparação, migração, auditoria, benchmark e manutenção. |
| `tests` | Testes automatizados. |
| `docs` | Diagramas, resultados de auditoria e documentação do projeto. |

## 3. Modelo de dados

O modelo persistente está definido em `prisma/schema.prisma`.

As entidades centrais são:

- **Schedule:** representa uma versão de horário. Pode ser identificada como principal e pode referenciar a versão de origem através de `parentId`.
- **Course:** representa uma unidade curricular.
- **Shift:** representa um turno de uma unidade curricular. A relação recursiva pai/filho suporta o desdobramento de turnos.
- **Lesson:** representa uma ocorrência concreta de aula, com data, intervalo horário, turno, sala opcional, número de inscritos, docente e metadados de origem.
- **Room:** representa uma sala, com capacidade, tipo e características.
- **RoomFeature:** representa uma característica de sala que pode ser associada tanto às salas como aos requisitos dos turnos.
- **Rule:** guarda as regras configuráveis, o seu estado, gravidade e parâmetros.
- **Violation:** regista uma incidência associada a uma versão e a uma aula, podendo identificar uma segunda aula envolvida.
- **ScheduleChange:** regista a operação aplicada e os estados anterior e posterior, bem como a política de avaliação.

A opção por separar `Schedule` de `Lesson` permite manter várias versões do mesmo horário. Cada versão tem as suas ocorrências, enquanto as operações de alteração criam uma nova versão. Assim, a versão original não é modificada durante uma simulação.

A relação entre `Shift` e `Course` permite agrupar as ocorrências por unidade curricular e turno. A relação entre `Shift` e `RoomFeature` permite representar requisitos de infraestrutura sem codificar um conjunto fixo de características no próprio turno.

## 4. Implementação dos requisitos

### 4.1 R2 — Consulta, configuração e validação de horários

**Funcionalidade.** O utilizador seleciona uma versão, consulta as aulas e pode pesquisar por unidade curricular, turno, turma, sala ou docente, bem como filtrar por data. A validação executa as regras ativas e apresenta o número de aulas avaliadas, as incidências, as aulas afetadas, as aulas avaliáveis e a taxa de afetação. As incidências podem ser consultadas de forma paginada e permitem navegar para a aula correspondente.

**Regras consideradas.** O motor de domínio contempla, entre outras, duração consecutiva da mesma unidade curricular, sobreposição de turnos, grupos, docentes e salas, capacidade e tipo de sala, ausência de sala quando aplicável, intervalos inválidos e restrições dos calendários. A lista efetivamente executada depende das regras ativas na base de dados.

**Configuração.** É possível ativar ou desativar regras, alterar a gravidade entre erro e aviso e ajustar o limite temporal da regra de duração consecutiva.

**Decisão de desenho.** As regras são representadas por dados (`Rule`) em vez de estarem todas fixas na interface. Isto permite configurar o comportamento sem alterar o código para cada mudança de ativação, gravidade ou parâmetro. A avaliação fica no domínio, separada da apresentação, e as incidências são associadas à versão avaliada.

**Resultado.** O utilizador consegue identificar problemas concretos e perceber a sua distribuição, em vez de receber apenas uma indicação global de que o horário é válido ou inválido.

### 4.2 R4 — Sugestão e atribuição de salas

**Funcionalidade.** Ao selecionar uma aula, o sistema apresenta salas elegíveis. A elegibilidade considera:
- capacidade igual ou superior ao número de inscritos;
- compatibilidade do tipo de sala;
- presença das características exigidas pelo turno;
- ausência de outra aula na mesma sala durante o intervalo em causa.

As salas elegíveis são ordenadas pela menor capacidade excedente, privilegiando uma utilização mais ajustada da infraestrutura. A atribuição é novamente validada no servidor antes de ser guardada.

**Decisão de desenho.** A sugestão e a atribuição são operações distintas. A sugestão ajuda o utilizador a escolher, mas não é considerada uma autorização definitiva: a elegibilidade é verificada novamente no momento da gravação, evitando depender apenas de dados apresentados anteriormente na interface.

A sala é opcional em `Lesson`, o que permite importar horários ainda sem alocação e realizar a atribuição posteriormente. A relação muitos-para-muitos entre salas/características e turnos/características exigidas evita limitar o modelo a um único tipo de equipamento.

**Resultado.** A escolha é explicável por critérios concretos e a aplicação evita atribuições incompatíveis com a capacidade, os requisitos ou a disponibilidade.

### 4.3 R8 — Alterações ad hoc e avaliação do impacto

**Operações disponíveis.**
- alterar a data e hora de uma ocorrência, preservando a duração;
- alterar o número de inscritos;
- atribuir/alterar o docente de todas as ocorrências do turno na nova versão;
- desdobrar um turno em dois grupos, distribuindo os inscritos e procurando uma sala para a nova ocorrência.

**Processo de execução.** O comando identifica a versão de origem e a aula selecionada, valida a operação, determina as datas afetadas e calcula a avaliação anterior. É criada uma nova versão associada à origem por `parentId`; as aulas não alteradas são copiadas na base de dados e as ocorrências modificadas são inseridas com novos identificadores. Depois da alteração, o sistema reavalia as aulas das datas afetadas e regista a operação e os resultados em `ScheduleChange`.

**Avaliação do impacto.** O painel apresenta indicadores antes/depois, diferenças em pontos percentuais, novas incidências e incidências resolvidas. Nas alterações ad hoc, a avaliação limita-se às datas afetadas, mas considera todas as aulas dessas datas, permitindo detetar conflitos com outras aulas que não foram diretamente editadas. A geração de um horário completo é avaliada sobre o horário completo.

**Decisão de desenho.** A criação de versões preserva a reversibilidade e permite comparar cenários. A análise por datas afetadas reduz o volume de dados carregados e processados em alterações localizadas. A avaliação inclui todas as aulas dos dias em causa, em vez de avaliar apenas a aula editada, porque os conflitos são relacionais. A geração completa mantém uma análise global por poder alterar muitas ocorrências.

**Limitação conhecida.** A atribuição de docente não existe nos ficheiros de origem. O sistema suporta o campo e a regra de conflito, mas a deteção depende da introdução dos docentes.

### 4.4 Funcionalidades complementares

**Geração de horários.** É possível gerar uma nova versão completa a partir de uma versão de referência, escolhendo o modo de geração disponível e o calendário de destino. O resultado regista o total de aulas, as alterações propostas e as aulas que ficaram por resolver. A versão original é preservada.

**Comparação.** O utilizador seleciona duas versões distintas. Ambas são avaliadas com o mesmo conjunto de regras ativas e os indicadores são apresentados lado a lado, incluindo aulas, aulas afetadas, incidências, taxa por critério, diferença em pontos percentuais e melhor resultado por critério. Não existe uma pontuação global ponderada: não foram definidos pesos que permitam compensar a melhoria de uma regra com a degradação de outra.

## 5. Persistência, integridade e desempenho

O SQLite foi escolhido por simplificar a instalação e execução local do protótipo. O Prisma fornece uma camada de acesso tipada e as migrações permitem evoluir o esquema sem recriar a base de dados. O comando de atualização da base de dados aplica migrações e cria uma cópia de segurança antes de atualizar uma base existente.

As operações que criam versões e aplicam alterações são executadas em transações, para que a nova versão, as aulas e o registo da alteração sejam persistidos de forma consistente. A cópia das aulas não alteradas numa simulação ad hoc é executada diretamente em SQL no SQLite, evitando carregar e voltar a inserir milhares de objetos individualmente.

A pesquisa usa um campo de texto preparado para reunir informação útil da aula, turno, unidade curricular, sala e docente. Existem índices orientados para a consulta por versão e intervalo temporal.

## 6. Verificação e testes

A estratégia de verificação combina testes de domínio, testes de integração com SQLite, testes de instalação e testes arquiteturais.

- **Domínio:** regras, conflitos, elegibilidade e operações de alteração.
- **Comparação:** seleção de duas versões e tratamento de identificadores inválidos ou repetidos.
- **SQLite:** migrações, preservação dos dados, pesquisa e paginação.
- **Instalação:** verificação do processo de configuração inicial.
- **Arquitetura:** verificação das dependências permitidas entre camadas.
- **Build e qualidade estática:** TypeScript, ESLint e compilação de produção.

Na execução de CI registada durante o desenvolvimento, os testes, a verificação SQLite, a auditoria e a compilação terminaram com sucesso. O benchmark de alterações utilizou uma base de teste com 26 003 aulas: a consulta paginada demorou 14 ms e a simulação com persistência 370 ms no ambiente de CI. Estes valores são indicativos desse ambiente e não devem ser interpretados como medições garantidas no computador do utilizador.

## 7. Pontos de melhoria

1. **Autenticação e autorização.** Implementar autenticação real e permissões por perfil, distinguindo, por exemplo, consulta, configuração de regras e alteração de horários.
2. **Atribuição de docentes na importação.** Integrar uma fonte de docentes para que a deteção de conflitos esteja disponível sem preenchimento manual.
3. **Auditoria temporal das regras.** Guardar a versão/conjunto de regras utilizado em cada avaliação. Atualmente, a comparação utiliza as regras ativas no momento, o que pode alterar a interpretação de avaliações históricas.
4. **Calendários e âmbito de avaliação.** Formalizar melhor as dependências entre datas, semestres, feriados e períodos de funcionamento, e ampliar testes para alterações que afetem vários dias ou períodos.
5. **Geração de horários.** Melhorar o algoritmo de geração, explicitar a função objetivo e permitir configurar prioridades e pesos, mantendo a explicabilidade das soluções não encontradas.
6. **Comparação avançada.** Permitir comparar versões com regras históricas equivalentes e apresentar filtros por curso, turno, período ou tipo de violação.
7. **Escalabilidade da persistência.** Se o sistema evoluir para utilização institucional concorrente, avaliar uma base de dados servidor (por exemplo, PostgreSQL), controlo de concorrência e estratégias de cache.
8. **Observabilidade e tratamento de erros.** Introduzir registos estruturados, métricas operacionais e mensagens de erro consistentes para facilitar diagnóstico e manutenção.
9. **Testes de interface ponta a ponta.** Complementar os testes automatizados existentes com cenários completos no browser para consulta, atribuição, alteração, geração e comparação.
10. **Gestão de versões e recuperação.** Disponibilizar na interface operações explícitas para identificar versões, restaurar uma versão de referência e consultar o histórico de alterações.

## 8. Conclusão

A solução implementa os fluxos centrais dos requisitos R2, R4 e R8 e organiza-os numa arquitetura em camadas que separa a lógica de negócio da interface e da persistência. O modelo de versões é a decisão estrutural mais importante: permite experimentar alterações, avaliar consequências e comparar alternativas sem modificar o horário de referência.

A implementação privilegia regras configuráveis, validação no servidor, transações e testes de separação arquitetural. Permanecem oportunidades de evolução, sobretudo na autenticação, integração dos dados de docentes, histórico das regras, geração de horários e testes de ponta a ponta.

## 9. Diagramas

Os diagramas são mantidos como artefactos versionados em `docs/`:

- [Diagrama de arquitetura em componentes](uml-arquitetura.puml)
- [Diagrama de classes do domínio](uml-dominio.puml)
- [BPMN — validação do horário (R2)](validacao-horario.bpmn)
- [BPMN — sugestão e atribuição de sala (R4)](alocacao-sala.bpmn)
- [BPMN — alteração e análise de impacto (R8)](simulacao.bpmn)

Os diagramas descrevem a implementação documentada no repositório e devem ser atualizados em conjunto com alterações relevantes ao modelo de dados, aos casos de uso ou às regras de negócio.
