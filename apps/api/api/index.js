import { initDb, closeDb } from '../src/db/index.js';
import { createApp } from '../src/app.js';

let initialized = false;
let appInstance = null;

export default async function handler(req, res) {
  if (!initialized) {
    await initDb();
    appInstance = createApp();
    initialized = true;
  }
  return appInstance(req, res);
}
