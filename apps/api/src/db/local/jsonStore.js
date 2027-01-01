import fs from 'node:fs';
import path from 'node:path';
import { generateObjectId } from '../../core/crypto.js';

function getValueByPath(obj, keyPath) {
  return keyPath.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
}

function compareValues(a, b) {
  if (a === b) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  const da = a instanceof Date ? a.getTime() : typeof a === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(a) ? Date.parse(a) : a;
  const db = b instanceof Date ? b.getTime() : typeof b === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(b) ? Date.parse(b) : b;
  if (da < db) return -1;
  if (da > db) return 1;
  return 0;
}

function matchesFilter(doc, filter = {}) {
  for (const [key, expected] of Object.entries(filter)) {
    if (key === '$or' && Array.isArray(expected)) {
      if (!expected.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    const actual = getValueByPath(doc, key);
    if (expected && typeof expected === 'object' && !(expected instanceof Date) && !Array.isArray(expected)) {
      for (const [op, opVal] of Object.entries(expected)) {
        if (op === '$gte' && (actual == null || compareValues(actual, opVal) < 0)) return false;
        if (op === '$gt' && (actual == null || compareValues(actual, opVal) <= 0)) return false;
        if (op === '$lte' && (actual == null || compareValues(actual, opVal) > 0)) return false;
        if (op === '$lt' && (actual == null || compareValues(actual, opVal) >= 0)) return false;
        if (op === '$ne' && compareValues(actual, opVal) === 0) return false;
        if (op === '$in' && (!Array.isArray(opVal) || !opVal.includes(actual))) return false;
        if (op === '$nin' && Array.isArray(opVal) && opVal.includes(actual)) return false;
        if (op === '$exists' && Boolean(actual !== undefined) !== Boolean(opVal)) return false;
        if (op === '$regex') {
          const flags = expected.$options || '';
          const re = opVal instanceof RegExp ? opVal : new RegExp(opVal, flags);
          if (!re.test(String(actual ?? ''))) return false;
        }
      }
    } else if (expected instanceof Date) {
      if (compareValues(actual, expected.toISOString()) !== 0) return false;
    } else if (actual !== expected) {
      return false;
    }
  }
  return true;
}

function clone(val) {
  return JSON.parse(JSON.stringify(val));
}

function serializeDates(obj) {
  if (obj instanceof Date) return obj.toISOString();
  if (Array.isArray(obj)) return obj.map(serializeDates);
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = v === undefined ? null : serializeDates(v);
    }
    return out;
  }
  return obj;
}

export class LocalJsonStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.mode = 'local-json';
    this.data = {};
    this._persistTimer = null;
  }

  async connect() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        this.data = JSON.parse(raw || '{}');
      } catch {
        // Backup corrupted file rather than silently overwriting user data
        const backup = `${this.filePath}.corrupt-${Date.now()}`;
        fs.copyFileSync(this.filePath, backup);
        this.data = {};
      }
    } else {
      this.data = {};
      this._flushNow();
    }
  }

  async disconnect() {
    if (this._persistTimer) {
      clearTimeout(this._persistTimer);
      this._persistTimer = null;
    }
    this._flushNow();
  }

  _bucket(name) {
    if (!Array.isArray(this.data[name])) this.data[name] = [];
    return this.data[name];
  }

  _flushNow() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  _save() {
    this._flushNow();
  }

  async find(collection, filter = {}, { sort = null, limit = 0, skip = 0 } = {}) {
    let items = this._bucket(collection).filter((d) => matchesFilter(d, filter));
    if (sort && typeof sort === 'object') {
      const entries = Object.entries(sort);
      items = [...items].sort((a, b) => {
        for (const [k, dir] of entries) {
          const cmp = compareValues(getValueByPath(a, k), getValueByPath(b, k));
          if (cmp !== 0) return dir < 0 ? -cmp : cmp;
        }
        return 0;
      });
    }
    if (skip > 0) items = items.slice(skip);
    if (limit > 0) items = items.slice(0, limit);
    return clone(items);
  }

  async findOne(collection, filter = {}, options = {}) {
    const rows = await this.find(collection, filter, { ...options, limit: 1 });
    return rows[0] || null;
  }

  async findById(collection, id) {
    if (!id) return null;
    return this.findOne(collection, { _id: String(id) });
  }

  async count(collection, filter = {}) {
    return this._bucket(collection).filter((d) => matchesFilter(d, filter)).length;
  }

  async insertOne(collection, doc) {
    const now = new Date().toISOString();
    const record = serializeDates({
      _id: doc._id ? String(doc._id) : generateObjectId(),
      ...doc,
      createdAt: doc.createdAt ?? now,
      updatedAt: doc.updatedAt ?? now,
    });
    this._bucket(collection).push(record);
    this._save();
    return clone(record);
  }

  async insertMany(collection, docs) {
    if (!Array.isArray(docs) || docs.length === 0) return [];
    const now = new Date().toISOString();
    const bucket = this._bucket(collection);
    const created = docs.map((doc) =>
      serializeDates({
        _id: doc._id ? String(doc._id) : generateObjectId(),
        ...doc,
        createdAt: doc.createdAt ?? now,
        updatedAt: doc.updatedAt ?? now,
      }),
    );
    bucket.push(...created);
    this._save();
    return clone(created);
  }

  async updateById(collection, id, patch) {
    const bucket = this._bucket(collection);
    const idx = bucket.findIndex((d) => d._id === String(id));
    if (idx === -1) return null;
    const next = serializeDates({
      ...bucket[idx],
      ...patch,
      _id: bucket[idx]._id,
      updatedAt: new Date().toISOString(),
    });
    bucket[idx] = next;
    this._save();
    return clone(next);
  }

  async upsertOne(collection, filter, patch) {
    const bucket = this._bucket(collection);
    const idx = bucket.findIndex((d) => matchesFilter(d, filter));
    if (idx !== -1) {
      const next = serializeDates({
        ...bucket[idx],
        ...patch,
        _id: bucket[idx]._id,
        updatedAt: new Date().toISOString(),
      });
      bucket[idx] = next;
      this._save();
      return { doc: clone(next), created: false };
    }
    const created = await this.insertOne(collection, { ...filter, ...patch });
    return { doc: created, created: true };
  }

  async deleteById(collection, id) {
    const bucket = this._bucket(collection);
    const idx = bucket.findIndex((d) => d._id === String(id));
    if (idx === -1) return false;
    bucket.splice(idx, 1);
    this._save();
    return true;
  }

  async deleteMany(collection, filter = {}) {
    const bucket = this._bucket(collection);
    const kept = bucket.filter((d) => !matchesFilter(d, filter));
    const removed = bucket.length - kept.length;
    if (removed > 0) {
      this.data[collection] = kept;
      this._save();
    }
    return removed;
  }
}
