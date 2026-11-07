CREATE TABLE `research_entries` (
  `id` integer PRIMARY KEY NOT NULL,
  `category` text NOT NULL,
  `platform` text NOT NULL,
  `title` text NOT NULL,
  `summary` text NOT NULL,
  `source_url` text NOT NULL,
  `observed_on` text NOT NULL,
  `detail` text DEFAULT '' NOT NULL,
  `updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `research_entries_source_day` ON `research_entries` (`source_url`, `observed_on`);
--> statement-breakpoint
CREATE INDEX `research_entries_recent` ON `research_entries` (`observed_on`, `updated_at`, `id`);
--> statement-breakpoint
CREATE TABLE `research_last_run` (
  `id` integer PRIMARY KEY NOT NULL,
  `status` text NOT NULL,
  `note` text NOT NULL,
  `finished_at` text NOT NULL,
  `entry_count` integer NOT NULL
);
