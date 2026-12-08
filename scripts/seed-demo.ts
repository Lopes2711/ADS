// Dados de demonstração (sem CSV). Uso: npm run seed
import { seedDatabase } from '../src/lib/seed';

seedDatabase()
  .then(() => console.log('Dados de demonstração criados.'))
  .catch((e) => { console.error(e); process.exit(1); });
