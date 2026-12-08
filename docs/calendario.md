# Calendário de funcionamento

Restrições obrigatórias aplicadas no servidor, sem chamadas externas durante a navegação:

- Feriados nacionais obrigatórios (artigo 234.º do Código do Trabalho), incluindo Sexta-feira Santa, Páscoa e Corpo de Deus, calculados em cada ano civil.
- Feriado municipal de Lisboa: 13 de junho (Santo António).
- Domingos encerrados. Aos sábados, fim da aula até às 18:30 inclusive.
- Carnaval e feriados de outros municípios/regiões não são bloqueados por defeito.

As datas são civis de Lisboa, representadas em UTC no modelo existente (não se aplica uma conversão de fuso ao CSV). As restrições são avaliadas em memória, com cache anual. A auditoria inclui CAMPUS_CALENDAR como erro obrigatório, independente da tabela Rule. Os horários históricos mantêm-se intactos e podem ser auditados. A edição de uma ocorrência valida o seu novo bloco; não corrige automaticamente outras ocorrências históricas. A geração integral desloca ocorrências proibidas para datas próximas permitidas, preserva a duração e, quando não encontra sala, assinala a ocorrência para revisão. O modo apenas salas rejeita horários com blocos proibidos. A geração não inclui férias escolares ou outros encerramentos extraordinários.

## Validação

Executar `npm test`, `npm run test:sqlite` e `npm run benchmark:academic -- 2026` para reproduzir a validação. Os benchmarks arquivados em `generation-2026.json` e `generation-2027.json` medem apenas o algoritmo em memória, não incluem persistência nem interface.
