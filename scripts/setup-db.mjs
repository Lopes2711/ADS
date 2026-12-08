import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const database = fileURLToPath(new URL('../prisma/dev.db', import.meta.url));
const prisma = fileURLToPath(new URL('../node_modules/prisma/build/index.js', import.meta.url));

function run(command, args) {
    const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error(`Comando falhou: ${command} ${args.join(' ')}`);
}

try {
    if (!existsSync(prisma)) throw Error('Dependências em falta. Execute npm ci.');
    if (existsSync(database) && statSync(database).size > 0) {
        const candidates = process.platform === 'win32'
            ? [['python'], ['py', '-3'], ['python3']]
            : [['python3'], ['python']];
        const python = candidates.find(([cmd, ...args]) => {
            const result = spawnSync(cmd, [...args, '--version'], { encoding: 'utf8' });
            return result.status === 0 && /Python 3\./.test(result.stdout + result.stderr);
        });
        if (!python) throw Error('Instale Python 3 para atualizar a base de dados existente.');
        run(python[0], [...python.slice(1), '-X', 'utf8', 'scripts/upgrade-db.py']);
    } else {
        // Never reset or accept data loss on an existing database.
        run(process.execPath, [prisma, 'db', 'push', '--skip-generate']);
    }
    run(process.execPath, [prisma, 'generate', '--schema=prisma/schema.prisma']);
    console.log('Base de dados e Prisma Client prontos. Inicie com npm run dev.');
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
