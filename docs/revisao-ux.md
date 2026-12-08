# Revisão de UX, desempenho e geração integral

## Interface

Seis destinos no menu: Visão geral, Horários, Alocação de salas, Regras e violações, Alterações e Dados. A geração faz parte de Horários, com o botão Novo horário. A rota anterior `/gerar` redireciona; Alterações usa `/simulacoes`. Texto reduzido a rótulos, valores, mensagens de erro e estados relevantes. Pesquisa, violações e salas elegíveis apresentam 10 resultados por página.

## Arquitetura

```mermaid
flowchart TD
 U[Utilizador] --> H[Horários]
 H --> G[Novo horário: referência, nome, ano e modo]
 H --> L[Consulta paginada]
 U --> A[Alterações: selecionar ocorrência]
 U --> R[Regras: avaliação explícita]
 L --> DB[(SQLite / Prisma)]
 G --> P[Planeamento integral]
 A --> P2[Mover, desdobrar, alterar sala ou inscritos]
 R --> C[Cache por versão e política]
 C --> DB
 P --> T[Transação: nova versão e impacto]
 P2 --> T
 T --> DB
```

A geração usa todas as ocorrências da referência, com deslocamento por semanas inteiras, preservando dia da semana e duração. O ano pode ser igual ou diferente. As aulas sem solução são conservadas na nova versão, sinalizadas no impacto. A abordagem heurística não cria aulas ausentes do conjunto de dados, não conhece feriados oficiais e não garante o ótimo global.

As alterações ad hoc afetam a ocorrência selecionada. O desdobramento admite o mesmo bloco ou outro dia e hora. A grelha de 30 minutos entre 08:00 e 22:30 é uma decisão baseada nos horários observados, não uma regra institucional confirmada. Sábados e outros dias são aceites. A identificação de subgrupos permite horários simultâneos para irmãos e conserva conflitos com a turma original. Não existem listas individuais de alunos para confirmar repartições reais.

## Desempenho

A navegação normal não hidrata o horário completo: consulta apenas a página pedida, a contagem necessária e metadados do seletor. As ocupações de salas são consultadas somente ao selecionar uma aula na página de alocação, filtradas pelo bloco temporal. A auditoria global é iniciada por ação explícita e reutilizada por versão/política. Os dados de impacto são lidos sob pedido e guardados após alterações como métricas e diferenças. A transação ad hoc copia as aulas inalteradas por uma única instrução SQL e escreve as aulas alteradas. Não há migração adicional do esquema.

## Validação

- Consultar os testes unitários atuais em `test-results.txt`.
- A geração integral para 2026/2027 a partir de 2022/2023 abrangeu 26 003 aulas; 24 872 com proposta, 1 131 sem solução nova. O tempo de cerca de 10 s corresponde apenas ao algoritmo em memória.
- Teste de SQLite, sintaxe TypeScript/TSX e tipos do motor puro executados.
- O build Next.js e o teste integrado no navegador permanecem pendentes: as dependências npm não estão disponíveis integralmente no ambiente. Não se pode afirmar uma latência real de navegação sem esse teste.

Ver plano de aceitação em `validacao.md`.
