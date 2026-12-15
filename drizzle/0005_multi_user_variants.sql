CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text,
	`created_at` text NOT NULL,
	`last_seen_at` text NOT NULL
);
--> statement-breakpoint
DROP INDEX `item_category_section_idx`;--> statement-breakpoint
ALTER TABLE `item` ADD `owner_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `item` ADD `group_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `item` ADD `model` text;--> statement-breakpoint
CREATE INDEX `item_owner_category_section_idx` ON `item` (`owner_id`,`category`,`section`);--> statement-breakpoint
CREATE INDEX `item_group_idx` ON `item` (`group_id`);--> statement-breakpoint
DROP INDEX `tag_name_unique`;--> statement-breakpoint
ALTER TABLE `tag` ADD `owner_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `tag_owner_name_idx` ON `tag` (`owner_id`,`name`);--> statement-breakpoint
ALTER TABLE `photo` ADD `cutout_path` text;--> statement-breakpoint
-- Each item starts alone in its own variant group.
UPDATE `item` SET `group_id` = `id`;--> statement-breakpoint
-- The items and tags so far belong to the first user in OIDC_ALLOWED_SUBS, when the setup wizard
-- stored that list. When the list comes from an env var, the owner stays '' here, and the server
-- gives the items to the first admin at start (adoptUnowned in src/lib/server/items.ts).
UPDATE `item` SET `owner_id` = (
	SELECT trim(CASE WHEN instr(`value`, ',') > 0 THEN substr(`value`, 1, instr(`value`, ',') - 1) ELSE `value` END)
	FROM `setting` WHERE `key` = 'OIDC_ALLOWED_SUBS'
) WHERE EXISTS (SELECT 1 FROM `setting` WHERE `key` = 'OIDC_ALLOWED_SUBS' AND trim(`value`) <> '');--> statement-breakpoint
UPDATE `tag` SET `owner_id` = (
	SELECT trim(CASE WHEN instr(`value`, ',') > 0 THEN substr(`value`, 1, instr(`value`, ',') - 1) ELSE `value` END)
	FROM `setting` WHERE `key` = 'OIDC_ALLOWED_SUBS'
) WHERE EXISTS (SELECT 1 FROM `setting` WHERE `key` = 'OIDC_ALLOWED_SUBS' AND trim(`value`) <> '');