// Uso: npm run import:csv [-- <horario.csv> <salas.csv>]   (por omissão usa data/)
import { readFileSync } from 'node:fs';
import { importFromCsv } from '../src/lib/importer/persist';
import { HORARIO_FILE, SALAS_FILE, dataPath } from '../src/lib/importer/paths';

const [horario = dataPath(HORARIO_FILE), salas = dataPath(SALAS_FILE)] = process.argv.slice(2);
importFromCsv(readFileSync(horario, 'utf8'), readFileSync(salas, 'utf8'))
  .then((s) => console.log(JSON.stringify(s, null, 2)))
  .catch((e) => { console.error(e); process.exit(1); });
