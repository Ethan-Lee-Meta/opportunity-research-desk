import { readFileSync } from 'node:fs';
import { openResearchDatabase, transaction } from './storage.mjs';

const filename = process.argv[2];
if (!filename) throw new Error('Usage: npm run import-research -- path/to/research-snapshot.json');
const { entries, lastRun } = JSON.parse(readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''));
if (!Array.isArray(entries)) throw new Error('Snapshot is missing entries.');
const db = openResearchDatabase();
try {
  const added = transaction(db, () => {
    const add = db.prepare(`
      INSERT INTO research_entries (category, platform, title, summary, source_url, observed_on, detail, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (source_url, observed_on) DO UPDATE SET
        category = excluded.category, platform = excluded.platform, title = excluded.title,
        summary = excluded.summary, detail = excluded.detail, updated_at = excluded.updated_at
      WHERE excluded.updated_at > research_entries.updated_at
    `);
    let count = 0;
    for (const row of entries) {
      count += Number(add.run(row.category, row.platform, row.title, row.summary, row.source_url,
        row.observed_on, row.detail, row.updated_at).changes);
    }
    if (lastRun) db.prepare(`
      INSERT INTO research_last_run (id, status, note, finished_at, entry_count) VALUES (1, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET status = excluded.status, note = excluded.note,
        finished_at = excluded.finished_at, entry_count = excluded.entry_count
      WHERE excluded.finished_at > research_last_run.finished_at
    `).run(lastRun.status, lastRun.note, lastRun.finished_at, lastRun.entry_count);
    return count;
  });
  console.log('Imported research records:', added);
} finally {
  db.close();
}
