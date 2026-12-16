-- Size systems. src/lib/server/db/index.ts (backfillSizes) then reads each old size text with
-- parseLegacySize (src/lib/shared/sizes.ts) when the database opens. A size that it cannot read
-- becomes the system "other" with its text unchanged.
ALTER TABLE `item` ADD `size_system` text;--> statement-breakpoint
ALTER TABLE `item` ADD `size_width` text;