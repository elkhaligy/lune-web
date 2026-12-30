CREATE TABLE `ai_usage` (
	`day` text NOT NULL,
	`bucket` text NOT NULL,
	`weighted_tokens` integer NOT NULL,
	`requests_count` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`day`, `bucket`)
);
--> statement-breakpoint
CREATE TABLE `song_translations` (
	`lyrics_hash` text NOT NULL,
	`target_language` text NOT NULL,
	`prompt_version` integer NOT NULL,
	`source_language` text NOT NULL,
	`dialect` text NOT NULL,
	`translations_json` text NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`lyrics_hash`, `target_language`, `prompt_version`)
);
--> statement-breakpoint
CREATE TABLE `word_lookups` (
	`lookup_hash` text NOT NULL,
	`target_language` text NOT NULL,
	`prompt_version` integer NOT NULL,
	`meaning` text NOT NULL,
	`lemma` text NOT NULL,
	`part_of_speech` text NOT NULL,
	`note` text NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`lookup_hash`, `target_language`, `prompt_version`)
);
