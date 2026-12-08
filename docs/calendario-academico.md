# Calendário académico e pesquisa

## Atualizar uma instalação existente

Aplicar `ADS_Semestres_Refactor.patch` sobre `ADS_Calendario_Academico`. Parar o servidor. Executar `npm run upgrade:db` (Python 3 e dependências npm instaladas); o comando cria uma cópia de segurança `prisma/dev.db.backup-*`, conserva os horários e converte a coluna de semestre para `firstSemester` (0/1). A migração reclassifica horários importados que já têm calendário segundo a coluna Dia; versões derivadas mantêm a classificação guardada, convertida de 2 para 0. Também elimina regras e violações antigas de docentes e limpa o histórico de avaliações. Não reimportar a base.

Abrir a página **Dados**, selecionar o horário de referência, preencher as quatro datas reais e guardar. Um horário anterior ao patch não tem datas de semestre inventadas. A aplicação só gera novas versões ou efetua alterações ad hoc depois desta definição.

## Instalação nova e importação

- Interface: `npm ci`, `npm run setup:db`, `npm run dev`, abrir Dados e preencher o calendário antes de importar os CSV fornecidos (transformados em `data/prepared.json`).
- Terminal: `npm run setup:data` pede as quatro datas num terminal interativo. Também aceita `npm run setup:data -- --calendar caminho.json` ou a variável `ADS_IMPORT_CALENDAR` com um objeto JSON. Para mudar os CSV de origem, colocar os novos ficheiros com o formato esperado em `data/` e executar `npm run prepare:data` antes de importar numa base nova.
- `tests/source-calendar.example.json` é uma configuração de teste, não o calendário académico oficial. O CSV fornecido contém datas de 02/09/2022 a 07/06/2023, com muito mais aulas no primeiro semestre.

## Comportamento

1. O calendário é geral, com quatro datas inclusivas: início e fim do primeiro semestre, início e fim do segundo. O intervalo entre ambos é não letivo. O início do ano é o início do primeiro semestre, e o fim do ano é o fim do segundo.
2. Interrupções: adicionar/remover tantas linhas quanto necessário, por todas as UCs, curso (código) ou UC (nome). As datas inicial e final são inclusivas. A lista específica de uma UC substitui a lista de curso e geral; a lista específica de um curso substitui a lista geral desse curso. Interrupções dentro de uma mesma lista acumulam-se. Para uma aula partilhada por vários cursos, sem exceção de UC, qualquer calendário efetivo de curso que esteja interrompido bloqueia a aula partilhada. Os feriados nacionais, Santo António, domingos e limites de sábado não admitem override.
3. Cada ocorrência tem `firstSemester`: 1 quando a data da coluna `Dia` é anterior ou igual ao fim do 1.º semestre indicado na importação; 0 nos restantes casos. Não se infere a partir do nome da UC ou de turnos vizinhos. A data pode ficar num intervalo histórico não letivo; a classificação continua binária e a auditoria assinala a incompatibilidade. Curso, UC e código completo do turno são conservados por ocorrência. A migração não altera datas históricas. Uma versão gerada usa sempre a classificação guardada da sua referência, sem recalcular o semestre segundo as datas do destino.
4. Em **Horários > + Novo horário**, definir as quatro datas do ano pretendido, o nome e interrupções, independentemente do calendário da referência (inclusive se o ano letivo for igual). As datas sugeridas pelo seletor de anos são editáveis e não são datas oficiais. A geração mantém todas as ocorrências, duração, identidade de curso/UC/turno e semestre. Considera todos os dias úteis permitidos antes de pesquisar sábados; estes terminam até às 18:30. Não utiliza domingos, feriados ou interrupções. Se não existe um bloco permitido para uma aula, a operação é rejeitada atomicamente, em vez de eliminar a aula ou colocá-la no semestre errado. Se existe bloco mas não solução de sala/qualidade, preserva a ocorrência e assinala-a para revisão. Não garante ótimo global.
5. A geração considera blocos de 30 minutos e indexa a ocupação diária das salas, turnos e turmas em máscaras de até 29 posições. Os dados históricos contêm inícios e fins alinhados a 30 minutos; para outros intervalos a máscara é conservadora. Os blocos preferidos são calculados relativamente ao início do semestre de referência. Na opção de manter blocos, um bloco proibido obriga a escolher o modo de gerar horas e salas ou ajustar calendário.
6. As alterações ad hoc, incluindo desdobramentos, conservam o semestre; a validação do servidor bloqueia datas fora do semestre, interrupções e dias/horas proibidos. O calendário é copiado para a versão resultante. O original permanece intacto.
7. A pesquisa é normalizada por Unicode NFD, remove diacríticos e converte para minúsculas. O campo `Lesson.searchText` é atualizado na importação, geração, alterações e migração. As listagens e as pesquisas de aulas sem solução filtram na base de dados e devolvem 10 aulas. Sugestões de âmbito são carregadas apenas ao pesquisar e devolvem no máximo 10 opções.

## Modelo UML (extensão)

```mermaid
classDiagram
 class Schedule {
   +String id
   +String calendarJson
 }
 class AcademicCalendar {
   +Date start1
   +Date end1
   +Date start2
   +Date end2
 }
 class AcademicBreak {
   +Date start
   +Date end
   +Scope scope
   +String target
 }
 class Lesson {
   +Int firstSemester
   +String searchText
   +Boolean generationUnresolved
 }
 Schedule *-- "0..1" AcademicCalendar : JSON persistido
 AcademicCalendar *-- "0..*" AcademicBreak
 Schedule "1" *-- "0..*" Lesson
 Lesson --> Shift
 Shift --> Course : UC
```

## Validação

`npm test` executa os testes unitários; `npm run test:sqlite` verifica as migrações e a conservação dos dados; `npm run benchmark:academic` executa a geração integral num cenário ilustrativo com os CSV fornecidos. Consultar `test-results.txt`, `generation-2026.json` e `generation-2027.json`.

O registo npm estava inacessível (EAI_AGAIN) no ambiente de desenvolvimento, pelo que a compilação Next.js e os testes no navegador não foram executados. O calendário de feriados continua a ser calculado localmente; o comando de comparação externa com Google Calendar da versão anterior não foi validado.
