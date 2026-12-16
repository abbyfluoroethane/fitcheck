-- Style fields. The old free fit text moves to fit_notes, and fit becomes a key of a list.
-- src/lib/server/db/index.ts (backfillStyles) then reads each fit note with parseLegacyStyle
-- (src/lib/shared/styles.ts) one time, when the database opens: it runs while the setting
-- styles_backfill_pending exists, and deletes it. Text that it cannot read stays in fit_notes.
ALTER TABLE `item` ADD `fit_notes` text;--> statement-breakpoint
ALTER TABLE `item` ADD `cut` text;--> statement-breakpoint
ALTER TABLE `item` ADD `rise` text;--> statement-breakpoint
ALTER TABLE `item` ADD `length` text;--> statement-breakpoint
ALTER TABLE `item` ADD `inseam` real;--> statement-breakpoint
ALTER TABLE `item` ADD `silhouette` text;--> statement-breakpoint
ALTER TABLE `item` ADD `neckline` text;--> statement-breakpoint
ALTER TABLE `item` ADD `sleeve` text;--> statement-breakpoint
ALTER TABLE `item` ADD `heel` text;--> statement-breakpoint
ALTER TABLE `item` ADD `heel_shape` text;--> statement-breakpoint
ALTER TABLE `item` ADD `heel_height` real;--> statement-breakpoint
ALTER TABLE `item` ADD `platform_height` real;--> statement-breakpoint
UPDATE `item` SET `fit_notes` = `fit`, `fit` = NULL WHERE `fit` IS NOT NULL;--> statement-breakpoint
INSERT OR REPLACE INTO `setting` (`key`, `value`, `updated_at`) VALUES ('styles_backfill_pending', '1', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
