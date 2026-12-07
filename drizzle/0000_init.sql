CREATE TABLE `item` (
	`id` text PRIMARY KEY NOT NULL,
	`category` text NOT NULL,
	`section` text NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`color` text DEFAULT '' NOT NULL,
	`color_secondary` text,
	`size` text,
	`fit` text,
	`status` text DEFAULT 'ok' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`acquired_on` text,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "item_category_check" CHECK("item"."category" in ('tops', 'bottoms', 'dresses_skirts', 'outerwear', 'shoes', 'underwear_accessories')),
	CONSTRAINT "item_status_check" CHECK("item"."status" in ('love', 'ok', 'rarely', 'donate'))
);
--> statement-breakpoint
CREATE INDEX `item_category_section_idx` ON `item` (`category`,`section`);--> statement-breakpoint
CREATE INDEX `item_status_idx` ON `item` (`status`);--> statement-breakpoint
CREATE TABLE `item_tag` (
	`item_id` text NOT NULL,
	`tag_id` integer NOT NULL,
	PRIMARY KEY(`item_id`, `tag_id`),
	FOREIGN KEY (`item_id`) REFERENCES `item`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `item_tag_tag_idx` ON `item_tag` (`tag_id`);--> statement-breakpoint
CREATE TABLE `photo` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`original_path` text NOT NULL,
	`thumb_path` text NOT NULL,
	`mcp_path` text NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `item`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `photo_item_idx` ON `photo` (`item_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `photo_one_primary_idx` ON `photo` (`item_id`) WHERE "photo"."is_primary" = 1;--> statement-breakpoint
CREATE TABLE `tag` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tag_name_unique` ON `tag` (`name`);