import { env } from '../core/env.js';
import { logger } from '../core/logger.js';
import { LocalJsonStore } from './local/jsonStore.js';
import { MongooseStore } from './mongoose/models.js';
export { COLLECTIONS } from './collections.js';

let activeDb = null;

export async function initDb(customOptions = {}) {
  if (activeDb && !customOptions.forceNew) return activeDb;

  const mongoUri = customOptions.mongoUri ?? env.MONGODB_URI;
  if (mongoUri) {
    const store = new MongooseStore(mongoUri);
    await store.connect();
    activeDb = store;
    logger.info('Connected to MongoDB Atlas database.');
    return activeDb;
  }

  const localPath = customOptions.localDbPath ?? env.LOCAL_DB_PATH;
  const store = new LocalJsonStore(localPath);
  await store.connect();
  activeDb = store;
  logger.info('Using local persistent JSON database (set MONGODB_URI for MongoDB Atlas).', {
    path: localPath,
  });
  return activeDb;
}

export function getDb() {
  if (!activeDb) {
    throw new Error('Database has not been initialized. Call initDb() first.');
  }
  return activeDb;
}

export async function closeDb() {
  if (activeDb) {
    await activeDb.disconnect();
    activeDb = null;
  }
}
