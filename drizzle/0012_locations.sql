-- Locations and wear state. Makes the location table, and adds location_id, wear and
-- last_worn_at to item (the rebuild adds the check on wear) and current_location_id to profile.
-- location_id stays null here: src/lib/server/db/index.ts (backfillLocations) makes one Closet
-- location for each owner and puts their items there, one time, when the database opens. It runs
-- while the setting locations_backfill_pending exists, and deletes it.
CREATE TABLE `location` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`archived_at` text
);
--> statement-breakpoint
CREATE INDEX `location_owner_idx` ON `location` (`owner_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `location_one_default_idx` ON `location` (`owner_id`) WHERE "location"."is_default" = 1;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_item` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text DEFAULT '' NOT NULL,
	`group_id` text DEFAULT '' NOT NULL,
	`category` text NOT NULL,
	`section` text NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`model` text,
	`color` text DEFAULT '' NOT NULL,
	`color_secondary` text,
	`size_system` text,
	`size` text,
	`size_width` text,
	`fit` text,
	`fit_notes` text,
	`cut` text,
	`rise` text,
	`length` text,
	`inseam` real,
	`silhouette` text,
	`neckline` text,
	`sleeve` text,
	`heel` text,
	`heel_shape` text,
	`heel_height` real,
	`platform_height` real,
	`fit_status` text,
	`fit_status_source` text,
	`quantity` integer DEFAULT 1 NOT NULL,
	`unit` text DEFAULT 'each' NOT NULL,
	`status` text DEFAULT 'ok' NOT NULL,
	`location_id` text,
	`wear` text DEFAULT 'clean' NOT NULL,
	`last_worn_at` text,
	`notes` text DEFAULT '' NOT NULL,
	`acquired_on` text,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`location_id`) REFERENCES `location`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "item_category_check" CHECK("__new_item"."category" in ('tops', 'bottoms', 'dresses_skirts', 'outerwear', 'shoes', 'underwear', 'sleep_lounge', 'accessories')),
	CONSTRAINT "item_status_check" CHECK("__new_item"."status" in ('love', 'ok', 'rarely', 'donate')),
	CONSTRAINT "item_wear_check" CHECK("__new_item"."wear" in ('clean', 'worn', 'dirty'))
);
--> statement-breakpoint
INSERT INTO `__new_item`("id", "owner_id", "group_id", "category", "section", "name", "brand", "model", "color", "color_secondary", "size_system", "size", "size_width", "fit", "fit_notes", "cut", "rise", "length", "inseam", "silhouette", "neckline", "sleeve", "heel", "heel_shape", "heel_height", "platform_height", "fit_status", "fit_status_source", "quantity", "unit", "status", "notes", "acquired_on", "archived_at", "created_at", "updated_at") SELECT "id", "owner_id", "group_id", "category", "section", "name", "brand", "model", "color", "color_secondary", "size_system", "size", "size_width", "fit", "fit_notes", "cut", "rise", "length", "inseam", "silhouette", "neckline", "sleeve", "heel", "heel_shape", "heel_height", "platform_height", "fit_status", "fit_status_source", "quantity", "unit", "status", "notes", "acquired_on", "archived_at", "created_at", "updated_at" FROM `item`;--> statement-breakpoint
DROP TABLE `item`;--> statement-breakpoint
ALTER TABLE `__new_item` RENAME TO `item`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `item_owner_category_section_idx` ON `item` (`owner_id`,`category`,`section`);--> statement-breakpoint
CREATE INDEX `item_status_idx` ON `item` (`status`);--> statement-breakpoint
CREATE INDEX `item_group_idx` ON `item` (`group_id`);--> statement-breakpoint
CREATE INDEX `item_owner_fit_status_idx` ON `item` (`owner_id`,`fit_status`);--> statement-breakpoint
CREATE INDEX `item_owner_location_idx` ON `item` (`owner_id`,`location_id`);--> statement-breakpoint
ALTER TABLE `profile` ADD `current_location_id` text;--> statement-breakpoint
INSERT OR REPLACE INTO `setting` (`key`, `value`, `updated_at`) VALUES ('locations_backfill_pending', '1', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
