# Revisão de UX, desempenho e geração de horários

## Decisões de desenho

Menu lateral com sete destinos, fundo neutro, texto de 16 px, botões com altura mínima de 44 px, foco visível, contraste de estados, layout responsivo e indicação de carregamento. A interface tem desenho próprio e mantém Next.js/Prisma/SQLite. A separação da consulta e do processamento demorado foi inspirada na arquitetura documentada pelo grupo LEI-122703, não na reprodução da sua interface.

## Arquitetura e fluxo

```mermaid
flowchart TD
  U[Utilizador] --> UI[Next.js: menu e formulários]
  UI --> V[Serviço de consulta paginada]
  V --> DB[(SQLite / Prisma)]
  UI --> A[Auditoria explícita]
  A --> C[Cache por versão e política]
  C --> DB
  UI --> G[Gerar proposta / simular alteração]
  G --> P[Planeamento e avaliação em memória]
  P --> T[Transação: nova versão e impacto]
  T --> DB
  T --> I[Relatório antes/depois]
```

```mermaid
sequenceDiagram
  actor U as Utilizador
  participant UI as Interface
  participant S as Serviço de geração
  participant D as SQLite
  U->>UI: Seleciona intervalo e modo
  UI->>S: Solicita proposta
  S->>D: Lê versão, salas e regras
  S->>S: Ordena aulas por escassez de salas
  S->>S: Procura horas e salas elegíveis
  S->>S: Avalia antes e depois
  S->>D: Grava versão e impacto em transação
  S-->>UI: Identificador da versão
  UI-->>U: Resultados e aulas sem solução
```

## Verificação

- 16 testes unitários, incluindo geração com conflito, preservação da origem e modo apenas salas.
- Teste de geração: 03–07/10/2022, 1 801 aulas, 1 734 com proposta e 67 sem solução; as restantes aulas do horário são preservadas. O relatório JSON contém as métricas de todo o horário antes e depois, não apenas da semana. O tempo é medido em memória, não representa latência da aplicação.
- O teste usa docentes desconhecidos porque os CSV não contêm docentes. O algoritmo não garante disponibilidade docente completa; não consulta bloqueios de indisponibilidade, nem planeia recorrências em conjunto, e não muda o dia das aulas. A geração é heurística limitada a 7 dias e preserva as ocorrências sem solução. Não equivale a construir um horário curricular de raiz.
- A cache assume versões imutáveis e alterações de regras via aplicação. Alterações externas diretamente no SQLite podem exigir reiniciar o servidor. A gravação das simulações continua síncrona.

## Aceitação no navegador (a executar)

1. Abrir Visão geral e navegar entre todas as páginas, medir latências no separador Network em modo de produção.
2. Abrir Simulações sem seleção, pesquisar uma UC e selecionar uma aula. Confirmar que os controlos aparecem e que a lista está paginada.
3. Gerar proposta para 03/10/2022, cinco dias, confirmar o resumo e a versão original intacta. Consultar a proposta em Horários.
4. Confirmar a avaliação de regras, modificar o limite de duração e repetir a auditoria.
5. Testar os dois modos de geração, a ausência de solução e o intervalo sem aulas. Confirmar que as operações falhadas não criam versões parciais.
6. Testar a navegação por teclado, dispositivos móveis, mensagens de erro, botões pendentes e persistência da base de dados.

O build e a aceitação no navegador não foram executados nesta sessão; o ambiente não possui a instalação completa do npm.
