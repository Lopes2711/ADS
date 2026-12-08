# Gestão de Horários — ISCTE

Aplicação web para consultar e apoiar a gestão de horários académicos. Permite importar horários e salas, identificar conflitos e situações a rever, sugerir salas adequadas e experimentar alterações sem modificar o horário principal.

## O que a aplicação permite

- **Importar dados:** carregar o ficheiro de horários e o catálogo de salas, ou utilizar os ficheiros de exemplo incluídos no projeto.
- **Consultar horários:** ver aulas, turnos, unidades curriculares, docentes e salas, com indicação das situações detetadas.
- **Verificar regras:** consultar os alertas do horário, ativar ou desativar regras e ajustar limites disponíveis.
- **Sugerir salas:** encontrar salas com capacidade, características e disponibilidade adequadas às aulas.
- **Experimentar alterações:** simular o desdobramento de turnos ou a mudança de docente, comparar o impacto e guardar o resultado como um cenário separado.

## Executar o projeto

**Requisitos:** Node.js 20 ou superior e npm.

1. Instalar as dependências:

   ```bash
   npm install
   ```

2. Criar o ficheiro `.env` a partir de `.env.example` e confirmar a configuração da base de dados.

3. Preparar a aplicação e importar os dados de exemplo:

   ```bash
   npm run setup
   ```

4. Iniciar a aplicação:

   ```bash
   npm run dev
   ```

A aplicação fica disponível em `http://localhost:3000`.

## Páginas

| Página | Para que serve |
|---|---|
| Início | Resumo do horário e alertas recentes |
| Horários | Consulta e filtragem das aulas |
| Regras e alertas | Gestão das regras e consulta das situações detetadas |
| Salas | Análise das salas e geração de sugestões |
| Alterações | Simulação de alterações e gestão de cenários |
| Importar dados | Importação de horários e catálogo de salas |

## Dados de exemplo

Os ficheiros de exemplo estão na pasta `data/`:

- `HorarioDeExemplo.csv` — informação das aulas, turnos e unidades curriculares;
- `ClassroomsCatalog.csv` — salas, capacidades e características.

A importação de novos ficheiros substitui os dados do horário e do catálogo atualmente carregados, bem como os cenários guardados. As regras configuradas são mantidas.

## Organização do projeto

- `src/app/` — páginas e ações da aplicação;
- `src/components/` — componentes da interface;
- `src/lib/importer/` — leitura, transformação e gravação dos ficheiros CSV;
- `src/lib/timetable/` — regras de validação, avaliação, sugestão de salas e simulação;
- `prisma/` — modelo de dados e migrações da base de dados;
- `data/` — ficheiros de exemplo;
- `scripts/` — importação, validação e testes.

## Comandos úteis

| Comando | Descrição |
|---|---|
| `npm run dev` | Iniciar em modo de desenvolvimento |
| `npm run build` | Preparar a versão de produção |
| `npm run start` | Executar a versão de produção |
| `npm run lint` | Verificar o código |
| `npm run typecheck` | Verificar os tipos TypeScript |
| `npm test` | Executar os testes automatizados |
| `npm run verify:data` | Validar os ficheiros de exemplo |
| `npm run import:csv` | Importar os ficheiros da pasta `data/` |
