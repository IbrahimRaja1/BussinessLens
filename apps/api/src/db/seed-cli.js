import { initDb, closeDb } from './index.js';
import { seedDemoData } from './seed.js';

await initDb();
const res = await seedDemoData({ force: true });
console.log('Seed finished:', res);
await closeDb();
