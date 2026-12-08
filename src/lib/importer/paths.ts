import path from 'node:path';

/** Ficheiros de exemplo versionados em `data/` (raiz do projeto). */
export const HORARIO_FILE = 'HorarioDeExemplo.csv';
export const SALAS_FILE = 'ClassroomsCatalog.csv';
export const dataPath = (file: string) => path.join(process.cwd(), 'data', file);
