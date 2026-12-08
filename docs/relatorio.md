# Projeto ADS · Gestão de horários académicos

## 1. Objetivo e âmbito

A aplicação dá suporte à gestão de horários do ISCTE e à avaliação das decisões de afetação de recursos. Os três requisitos são complementares: o R2 estabelece a informação e as regras de validação; o R4 sugere salas compatíveis; o R8 permite alterar pontualmente um horário e analisar o impacto de cada intervenção.

O ponto de partida é o ZIP ADS-main fornecido pelo grupo. O projeto original já incluía páginas para horários, regras, alocação, alterações e importação, modelos Prisma para horários, aulas, salas, turnos e docentes, um conjunto demonstrativo de dados e operações de alteração direta. A evolução substitui o conjunto demonstrativo por transformação dos dois CSV de apoio, reforça a análise de sequências de aulas e conflitos, implementa sugestões efetivas de salas e passa a guardar versões independentes. Não se utiliza uma ontologia: o enunciado permite um modelo de dados relacional e a estrutura original já contém Prisma/SQLite.

## 2. Arquitetura e decisões de desenho

| Componente | Tecnologia | Justificação |
|---|---|---|
| Interface | Next.js App Router, React, CSS | Aproveita as rotas do projeto; tabelas paginadas, formulários e comparação de versões |
| Backend | TypeScript, Server Actions | Mantém frontend e backend numa aplicação full-stack |
| Persistência | Prisma 5.22 e SQLite | Preserva o modelo relacional, permite consultas e transações |
| Transformação | Python 3, módulo csv/json | Leitura robusta do separador, BOM e campos CSV, sem dependências adicionais |
| Validação | TypeScript puro | Regras testáveis, independentes da interface e da persistência |
| Testes | Node.js test runner; SQLite via Python | Testes automatizados sem dependências de teste adicionais |
| Documentação | Mermaid UML, BPMN 2.0 XML, Markdown | Artefactos versionáveis e visualizáveis no GitHub ou modelador BPMN |

A aplicação separa as regras puras do domínio em `src/domain/scheduling/engine.ts`, os casos de uso e contratos em `src/application/`, a interface por funcionalidade em `src/features/` e a persistência em `src/infrastructure/persistence/prisma/`. As Server Actions são apenas adaptadores de entrada; comunicam com `AdsService`, que depende de uma porta de repositório e não do Prisma. O ponto de composição escolhe o adaptador Prisma/SQLite. A configuração das regras é orientada a dados: código, ativação, gravidade e parâmetros. A implementação não pretende ser um motor genérico de linguagens de regras; novos tipos de regras exigem implementação e teste adicionais.

A arquitetura de origem utilizava Tailwind; nesta entrega a interface utiliza CSS próprio para reduzir dependências de compilação CSS. As dependências originais permanecem no lockfile. A abordagem de alterações segue a ideia de Command (operação identificada e registada) e de snapshots (versões preservadas); não é uma implementação integral dos padrões GoF.

## 3. R2 – Modelo de dados e transformação

### Dados de origem e mapeamento

| CSV / coluna | Destino |
|---|---|
| ClassroomsCatalog / Nome sala, Edifício, Capacidade Normal | Room.name, building, capacity |
| Colunas de características do catálogo assinaladas com X | RoomFeature e relação muitos-para-muitos Room–RoomFeature |
| HorarioDeExemplo / Unidade de execução | Course.name (UC); chave técnica derivada do nome, não sigla oficial |
| Turno | Shift.name; chave derivada da UC e turno |
| Curso | Lesson.degreeSource, valor original |
| Turma | Lesson.groups, valor original; divisão por vírgula apenas para análise |
| Dia, Início, Fim | Lesson.date, startTime, endTime |
| Dia e fim do primeiro semestre indicado na importação | Lesson.firstSemester (1 se Dia <= fim; 0 caso contrário) |
| Inscritos no turno | Lesson.enrolled; Shift.enrolledStudents como valor de referência |
| Características da sala pedida para a aula | Lesson.requirement |
| Sala da aula | Lesson.roomId, se nome igual ao catálogo; Lesson.sourceRoom conserva o nome da origem |

O catálogo é a referência de capacidade e características; a lotação reportada e as características reais do horário permanecem no CSV original e não substituem o catálogo. A capacidade de exame e o dia da semana não são necessários para os requisitos selecionados; permanecem nas fontes. A hora civil do horário é guardada como representação UTC sem conversão de fuso, para evitar alterações dos valores originais. A aplicação atual não trata aulas que atravessem a meia-noite.

Resultado reproduzível da preparação: 26 019 linhas, 3 duplicados exatos eliminados, 13 linhas distintas com data/hora inválida ou ausente colocadas no relatório de rejeições, 26 003 aulas importáveis, 759 UCs identificadas pelo título, 1 727 turnos, 131 salas. A sala de origem `0S08` não existe com esse nome no catálogo (55 ocorrências); os identificadores em notação científica são preservados literalmente e não se inventam equivalências. Não há informação de docentes nos dois ficheiros. O intervalo temporal dos registos datados é 02/09/2022 a 07/06/2023.

### Modelo relacional

Mantêm-se Schedule, Course, Shift, Room, RoomFeature, Lesson, Rule e as restantes entidades originais. Acrescentam-se atributos por ocorrência (inscritos, requisito, grupos, identificação de origem e curso de origem), índice por versão/data, referência da versão anterior e ScheduleChange para guardar cada alteração, a política e os resultados antes/depois. O modelo Violation original é preservado para compatibilidade, mas a interface calcula as violações em tempo de consulta para evitar resultados desatualizados. Os snapshots de impacto são persistidos.

A identidade de uma aula é separada da sua representação através de `sourceKey`. Uma cópia conserva a chave da ocorrência original; uma nova ocorrência criada pelo desdobramento recebe nova chave. As associações aos turnos originais são preservadas pela relação pai/filho. Os objetos de referência não são modificados pelas simulações.

### Regras implementadas

| Código | Lógica |
|---|---|
| MAX_3H_CONSECUTIVAS | Bloco de aulas da mesma UC e turma na mesma data; união de intervalos contíguos/sobrepostos; violação se duração superior ao limite, por defeito 180 min. Quando não há turma, usa-se o turno como aproximação. |
| SHIFT_OVERLAP | Mesmo turno em aulas sobrepostas |
| GROUP_OVERLAP | Pelo menos um identificador de turma comum em aulas sobrepostas |
| ROOM_OVERLAP | Mesma sala identificada em aulas sobrepostas |
| ROOM_CAPACITY | Inscritos superiores à capacidade normal do catálogo |
| ROOM_TYPE | Requisito da aula não satisfeito pelas características do catálogo, quando existe mapeamento conhecido |
| MISSING_ROOM | Aula que requer sala mas sem atribuição registada e sem nome de origem pendente de identificação |
| INVALID_INTERVAL | Fim igual ou anterior ao início |

Dois intervalos [início,fim) sobrepõem-se quando início A < fim B e início B < fim A. Aulas que terminam exatamente quando outra começa não têm conflito de ocupação. A sequência de duração é agrupada por UC/turma/data e considera adjacência temporal exata; a regra pode ser parametrizada de 1 a 1440 minutos. A sobreposição de turmas é uma sinalização a verificar, dado que não se dispõe de inscrições individuais nem das relações entre opções alternativas.

O resultado apresenta ocorrências afetadas únicas por regra, incidências (uma regra pode afetar duas aulas), número avaliável e número não avaliado/não aplicável. A falta de evidência não é automaticamente conformidade. Regras novas podem ser acrescentadas ao catálogo e ao motor; parâmetros de regras existentes podem ser alterados pela interface. Os resultados históricos de cada simulação guardam a política usada na altura.

## 4. R4 – Sugestão de salas

Para a aula selecionada, o serviço pesquisa todas as salas e exclui as que não cumprem capacidade, característica exigida ou disponibilidade no intervalo pretendido. A condição de capacidade é capacidade >= inscritos. A característica é procurada nas colunas assinaladas do catálogo; a expressão `Sala/anfiteatro aulas` é interpretada como alternativa entre sala normal e anfiteatro. `Lab ISTA` não tem equivalência inequívoca no catálogo, pelo que não é tratado como incompatibilidade comprovada nem gera sugestões automáticas. Quando o requisito não é conhecido não se sugere uma sala como confirmadamente adequada. A disponibilidade corresponde às ocupações conhecidas na versão selecionada, não a um sistema externo de reservas.

As salas elegíveis são ordenadas de forma determinística por capacidade excedente (capacidade – inscritos) crescente e nome como desempate. Esta decisão é suficiente para o R4: o enunciado pede sugestões, não uma otimização global. Não se atribuem pesos arbitrários nem se apresenta TOPSIS como implementado. Se o grupo adicionar critérios independentes e mensuráveis (p. ex. distância e equipamentos preferenciais), pode introduzir TOPSIS com pesos iguais. A alocação simultânea de muitas aulas exigiria um algoritmo adicional de otimização global.

Ao confirmar uma sugestão, o backend verifica novamente a elegibilidade e cria uma versão; não altera diretamente o horário de referência. Nenhuma sala encontrada é um resultado legítimo, apresentado ao utilizador.

## 5. R8 – Alterações e impacto

As operações disponíveis são a alteração do número de inscritos de uma ocorrência, alteração de data/hora, atribuição de sala, e desdobramento do turno.

O utilizador escolhe a versão de origem e uma aula. O serviço valida os parâmetros, cria uma nova versão, copia as aulas e aplica a operação numa única transação. Se uma etapa falhar, a transação não publica alterações parciais. O horário original não muda. Para uma alteração ad hoc, as linhas inalteradas são copiadas diretamente no SQLite; em memória só são carregadas a aula selecionada e as aulas das datas de origem e destino. A avaliação é recalculada para todas as aulas dessas datas, permitindo detetar conflitos com outras UCs, turnos, turmas e salas sem voltar a analisar milhares de ocorrências não afetadas. A geração integral, por alterar o horário completo, continua a avaliar a versão completa. A cópia integral por versão é simples e rastreável, embora utilize mais espaço que uma representação por diferenças.

No desdobramento de uma aula selecionada, o grupo A recebe n inscritos e o B recebe N−n. Ambos são positivos, conservando a inscrição total. A aula original é substituída, na nova versão, por duas ocorrências associadas a turnos filhos. O grupo B pode manter o mesmo bloco ou ser deslocado para outra data/hora, incluindo sábado. A duração é preservada; a grelha usa 30 minutos e o intervalo 08:00–22:30 observado nos CSV. É procurada uma sala elegível para B, mantendo a sala de A; se não existir, B fica sem sala. Os identificadores de subgrupos distinguem irmãos na deteção de conflitos, conservando a relação com as turmas originais. A ausência de estudantes individuais impede comprovar a repartição real dos alunos, pelo que as relações entre desdobramentos independentes são tratadas conservadoramente.

Para cada regra i, o indicador de afetação é V_i = 100 × aulas afetadas / aulas avaliáveis. Sem aulas avaliáveis, o resultado é indeterminado. O impacto Δ_i = V_i(depois) − V_i(antes) é expresso em pontos percentuais; valores negativos indicam menor afetação. São também apresentados valores absolutos, denominadores e novas/resolvidas incidências por identidade da ocorrência. Uma alteração que cria conflitos não é considerada validada apenas por reduzir outro indicador. Não se agrega a qualidade numa pontuação única, porque não foram fornecidos pesos nem uma política formal de compensação entre critérios. Uma comparação por critério é mais transparente e satisfaz o R8.

## 6. Validação e resultados

A auditoria executada sobre os dados preparados encontra 7 791 incidências na configuração inicial. Ver `audit-results.json` para os denominadores e taxas. Entre os resultados: 1 869 aulas afetadas pela regra de duração, 3 328 por capacidade insuficiente, 650 por requisitos de sala não satisfeitos, 1 013 sem sala atribuída confirmada e 1 152 afetadas por sobreposições de turma. As incidências não correspondem à soma de aulas afetadas, pois pares podem originar uma incidência com duas aulas e uma aula pode violar várias regras. Os resultados dependem dos mapeamentos e pressupostos acima e não constituem validação institucional dos horários do ISCTE.

A validação automatizada inclui testes unitários, testes de arquitetura, auditoria dos dados, migrações e integridade referencial SQLite, instalação de dados e build Next.js/Prisma através da GitHub Actions. A validação manual dos fluxos no navegador segue o plano em `validacao.md`.

## 7. Limitações e evolução

Protótipo local sem controlo efetivo de acessos. O modelo User original permanece, mas não existe autenticação implementada nesta entrega. Não deve ser exposto numa rede pública. Mancha horária institucional e outras políticas exigem documentação oficial e dados adicionais. Não se introduzem regras institucionais não constantes do enunciado ou dos dados. A geração integral cobre todas as ocorrências da referência, mas não garante viabilidade global nem cria um currículo de raiz, não aprova/publica versões e não implementa TOPSIS nem um otimizador global. Não existe importação arbitrária pela interface; a importação dos dois CSV é reproduzível por CLI. A disponibilidade não é garantida fora dos dados fornecidos. A comparação não é causal quando se compara um conjunto de versões em vez de uma alteração individual; a aplicação guarda precisamente um snapshot por operação para mitigar essa limitação.

## 8. Conclusão

A entrega desenvolve o modelo relacional existente e três módulos complementares: gestão e validação de dados, sugestão de salas e avaliação de alterações ad hoc. As opções de desenho privilegiam rastreabilidade, extensibilidade, explicabilidade dos indicadores e conservação da versão original. A confirmação final de funcionamento exige a validação integrada documentada no plano de testes.

## Revisão de âmbito

A gestão de professores foi removida do âmbito, incluindo regras e operações. O R8 permanece implementado para desdobramento, alteração de inscritos, horários e salas, com avaliação do impacto. A deteção de conflitos entre professores não está abrangida. A geração de horários completos para o mesmo ou outro ano letivo está integrada no separador Horários.

## Revisão final – geração e desempenho

A geração é iniciada no separador Horários e grava uma nova versão nomeada para o ano letivo solicitado. O algoritmo ordena primeiro as aulas com menos salas elegíveis e maior número de inscritos, e procura blocos compatíveis por proximidade temporal, reservando salas, turnos e turmas em máscaras de ocupação diárias. São avaliadas todas as ocorrências do horário de origem; as que não têm nova solução são assinaladas para revisão. A geração não inventa aulas nem garante um ótimo global.

A navegação foi reduzida a 10 aulas por página, com consultas específicas e auditoria sob pedido. A avaliação integral e a persistência são operações explícitas. A duplicação das linhas inalteradas em alterações ad hoc é executada por SQL em SQLite; os resultados de impacto guardam métricas e diferenças, em vez de repetir todas as incidências de ambas as versões. O modelo Prisma não sofreu novas alterações.

## Calendário de funcionamento

Ver [restrições de calendário e validação](calendario.md). A regra obrigatória CAMPUS_CALENDAR é aplicada na geração, na alteração de ocorrências e na auditoria.


## Calendário académico e classificação binária

A classificação `firstSemester` pertence à ocorrência, não à UC. A geração de um novo horário conserva esse indicador, a UC, o curso e o turno. As quatro datas dos semestres e as interrupções do destino são introduzidas independentemente do calendário de origem, mesmo quando se trata do mesmo ano letivo. O relatório do calendário e os benchmarks atualizados estão em `docs/calendario-academico.md`, `docs/generation-2026.json` e `docs/generation-2027.json`.
