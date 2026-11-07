import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function transaction(db, callback) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function openResearchDatabase(path = process.env.DESK_DB ?? 'data/research.sqlite') {
  const filename = resolve(path);
  mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
  const directory = new URL('../drizzle/', import.meta.url);
  const migrations = readdirSync(directory).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
  transaction(db, () => {
    db.exec('CREATE TABLE IF NOT EXISTS desk_migrations (filename TEXT PRIMARY KEY)');
    const applied = db.prepare('SELECT 1 FROM desk_migrations WHERE filename = ?');
    const record = db.prepare('INSERT INTO desk_migrations (filename) VALUES (?)');
    for (const name of migrations) {
      if (applied.get(name)) continue;
      db.exec(readFileSync(new URL(name, directory), 'utf8'));
      record.run(name);
    }
  });
  return db;
}

export function workerDatabase(db) {
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      const bind = (...args) => ({ execute: () => statement.all(...args) });
      return { ...bind(), bind };
    },
    async batch(statements) {
      return transaction(db, () => statements.map(statement => ({ results: statement.execute() })));
    },
  };
}
