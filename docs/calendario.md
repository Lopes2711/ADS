# Calendário de funcionamento

Restrições obrigatórias aplicadas no servidor, sem chamadas externas durante a navegação:

- Feriados nacionais obrigatórios (artigo 234.º do Código do Trabalho), incluindo Sexta-feira Santa, Páscoa e Corpo de Deus, calculados em cada ano civil.
- Feriado municipal de Lisboa: 13 de junho (Santo António).
- Domingos encerrados. Aos sábados, fim da aula até às 18:30 inclusive.
- Carnaval e feriados de outros municípios/regiões não são bloqueados por defeito.

As datas são civis de Lisboa, representadas em UTC no modelo existente (não se aplica uma conversão de fuso ao CSV). As restrições são avaliadas em memória, com cache anual. A auditoria inclui CAMPUS_CALENDAR como erro obrigatório, independente da tabela Rule. Os horários históricos mantêm-se intactos e podem ser auditados. A edição de uma ocorrência valida o seu novo bloco; não corrige automaticamente outras ocorrências históricas. A geração integral desloca ocorrências proibidas para datas próximas permitidas, preserva a duração e, quando não encontra sala, assinala a ocorrência para revisão. O modo apenas salas rejeita horários com blocos proibidos. A geração não inclui férias escolares ou outros encerramentos extraordinários.

## Google Calendar

`npm run calendar:check -- 2027` consulta o calendário público de feriados portugueses do Google (ICS) e compara as datas locais com os eventos disponibilizados. Não exige conta nem chave. Não altera regras automaticamente: o Google pode incluir efemérides e feriados regionais que não devem ser bloqueados. O calendário local é a fonte operacional de segurança, baseada nas regras legais. A consulta externa não pôde ser validada neste ambiente; a aplicação não depende da disponibilidade da rede.

Fontes:
- https://diariodarepublica.pt/dr/legislacao-consolidada/lei/2009-34546475-46746675
- https://informacao.lisboa.pt/noticias/arquivo/detalhe/procissao-de-santo-antonio-2
- https://support.google.com/calendar/answer/13748345

## Validação

Resultados atuais: ver `docs/test-results.txt` e `docs/generation-2026.json`. O tempo de algoritmo não inclui gravação nem interface.
