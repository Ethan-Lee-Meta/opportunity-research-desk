import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const researchEntries = sqliteTable('research_entries', {
  id: integer('id').primaryKey(),
  category: text('category').notNull(),
  platform: text('platform').notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  sourceUrl: text('source_url').notNull(),
  observedOn: text('observed_on').notNull(),
  detail: text('detail').notNull().default(''),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('research_entries_source_day').on(table.sourceUrl, table.observedOn),
  index('research_entries_recent').on(table.observedOn, table.updatedAt, table.id),
]);

export const researchLastRun = sqliteTable('research_last_run', {
  id: integer('id').primaryKey(),
  status: text('status').notNull(),
  note: text('note').notNull(),
  finishedAt: text('finished_at').notNull(),
  entryCount: integer('entry_count').notNull(),
});

export const researchMonitorSync = sqliteTable('research_monitor_sync', {
  id: integer('id').primaryKey(),
  checkedAt: text('checked_at').notNull(),
  payload: text('payload').notNull(),
});
