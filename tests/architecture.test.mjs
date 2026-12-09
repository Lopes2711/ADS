import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const read = path => readFile(join(root, path), 'utf8');

function assertDoesNotContain(source, forbidden, layer) {
  for (const token of forbidden) {
    assert.equal(source.includes(token), false, layer + ' não deve depender de ' + token);
  }
}

test('domínio de horários não conhece a infraestrutura nem o framework', async () => {
  const source = await read('src/domain/scheduling/engine.ts');
  assertDoesNotContain(source, [
    '@prisma/client',
    'PrismaClient',
    "from 'next/",
    'from "next/',
    'node:fs',
    'node:sqlite',
    'fetch('
  ], 'O domínio');
});

test('camada aplicacional depende apenas de contratos e domínio', async () => {
  const files = [
    'src/application/ads-service.ts',
    'src/application/contracts/workspace.ts',
    'src/application/ports/ads-repository.ts'
  ];
  const sources = await Promise.all(files.map(read));
  for (const source of sources) {
    assertDoesNotContain(source, [
      '@prisma/client',
      'PrismaClient',
      "from 'next/",
      'from "next/',
      'infrastructure/persistence',
      '@/lib/prisma'
    ], 'A camada aplicacional');
  }
});

test('interface e ações não acedem diretamente ao Prisma', async () => {
  const files = [
    'src/features/workspace/Workspace.tsx',
    'src/features/workspace/components/Pending.tsx',
    'src/components/AcademicCalendar.tsx',
    'src/app/actions.ts',
    'src/app/api/calendar-targets/route.ts'
  ];
  const sources = await Promise.all(files.map(read));
  for (const source of sources) {
    assertDoesNotContain(source, [
      '@prisma/client',
      'PrismaClient',
      '@/lib/prisma',
      'infrastructure/persistence/prisma'
    ], 'A interface e a camada de entrada');
  }
});

test('infraestrutura de persistência não depende do framework web', async () => {
  const files = [
    'src/infrastructure/composition.ts',
    'src/infrastructure/persistence/prisma/client.ts',
    'src/infrastructure/persistence/prisma/calendar-targets.ts',
    'src/infrastructure/persistence/prisma/repository.ts',
    'src/infrastructure/persistence/prisma/schedule-commands.ts',
    'src/infrastructure/persistence/prisma/workspace-query.ts'
  ];
  const sources = await Promise.all(files.map(read));
  for (const source of sources) {
    assertDoesNotContain(source, [
      "from 'next/",
      'from "next/',
      'scripts/'
    ], 'A infraestrutura');
  }
});

test('a pasta data contém dados, não documentação Markdown', async () => {
  const entries = await readdir(join(root, 'data'));
  assert.ok(entries.includes('HorarioDeExemplo.csv'));
  assert.ok(entries.includes('ClassroomsCatalog.csv'));
  assert.equal(entries.some(entry => entry.toLowerCase().endsWith('.md')), false);
});

test('simulações ad hoc só carregam e reavaliam as datas afetadas', async () => {
  const source = await read('src/infrastructure/persistence/prisma/schedule-commands.ts');
  assert.match(source, /if \(generationMode\)\s*\{\s*original = await snapshot\(scheduleId, t\)/);
  assert.match(source, /where: \{ scheduleId, OR: dayRanges \}/);
  assert.match(source, /const newer = generationMode\s*\?\s*await snapshot\(scenario\.id, t\)/);
});

test('a pasta docs não contém documentação Markdown da aplicação', async () => {
  const entries = await readdir(join(root, 'docs'));
  assert.equal(entries.some(entry => entry.toLowerCase().endsWith('.md')), false);
});

test('R2, R4 e R8 mantêm os fluxos funcionais e a criação de horários', async () => {
  const [workspace, commands, engine, rulesQuery, compareUi, compareQuery] = await Promise.all([
    read('src/features/workspace/Workspace.tsx'),
    read('src/infrastructure/persistence/prisma/schedule-commands.ts'),
    read('src/domain/scheduling/engine.ts'),
    read('src/infrastructure/persistence/prisma/workspace-query.ts'),
    read('src/features/comparison/CompareWorkspace.tsx'),
    read('src/domain/scheduling/comparison.ts')
  ]);

  assert.match(workspace, /GenerateForm/);
  assert.match(commands, /kind === 'Geração'/);
  assert.match(workspace, /Validar horário/);
  assert.match(workspace, /Configurar regras/);
  assert.match(workspace, /Atribuir sala/);
  assert.match(workspace, /Desdobrar turno/);
  assert.match(workspace, /Alterar docente do turno/);
  assert.match(engine, /TEACHER_OVERLAP/);
  assert.match(rulesQuery, /selectSchedulePair/);
  assert.match(compareUi, /name="left"/);
  assert.match(compareUi, /name="right"/);
  assert.match(compareQuery, /Seleciona duas versões diferentes/);
});

test('a limpeza de versões preserva horários principais e cria backup', async () => {
  const source = await read('scripts/cleanup-derived-schedules.py');
  assert.match(source, /WHERE "isMain" = 1/);
  assert.match(source, /DELETE FROM "Schedule" WHERE "isMain" = 0/);
  assert.match(source, /db\.backup\(destination\)/);
  assert.match(source, /remaining_lesson_counts != original_lesson_counts/);
});
