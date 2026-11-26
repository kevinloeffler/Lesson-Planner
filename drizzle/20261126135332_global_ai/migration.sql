CREATE TABLE `ai_access` (
	`user_id` text PRIMARY KEY,
	`blocked` integer DEFAULT false NOT NULL,
	`daily_limit` integer,
	CONSTRAINT `fk_ai_access_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `ai_request` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` text NOT NULL,
	`task` text NOT NULL,
	`source` text NOT NULL,
	`ok` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_ai_request_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `ai_request_user_time_idx` ON `ai_request` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ai_request_time_idx` ON `ai_request` (`created_at`);