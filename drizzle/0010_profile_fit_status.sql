CREATE TABLE `current_size` (
	`owner_id` text NOT NULL,
	`size_system` text NOT NULL,
	`size` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`owner_id`, `size_system`)
);
--> statement-breakpoint
CREATE TABLE `measurement` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`kind` text NOT NULL,
	`value_cm` real NOT NULL,
	`measured_on` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `measurement_owner_kind_idx` ON `measurement` (`owner_id`,`kind`);--> statement-breakpoint
CREATE TABLE `profile` (
	`owner_id` text PRIMARY KEY NOT NULL,
	`length_unit` text DEFAULT 'in' NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `item` ADD `fit_status` text;--> statement-breakpoint
ALTER TABLE `item` ADD `fit_status_source` text;--> statement-breakpoint
CREATE INDEX `item_owner_fit_status_idx` ON `item` (`owner_id`,`fit_status`);