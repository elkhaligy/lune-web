CREATE TABLE `user_preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`target_language` text DEFAULT 'en' NOT NULL,
	`spotify_client_id` text DEFAULT '' NOT NULL,
	`updated_at` integer NOT NULL
);
