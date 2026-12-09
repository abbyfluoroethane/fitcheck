ALTER TABLE `item` ADD `quantity` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `item` ADD `unit` text DEFAULT 'each' NOT NULL;--> statement-breakpoint
-- Things that come in twos start as pairs. The same rule as defaultUnit in src/lib/shared/units.ts.
UPDATE `item` SET `unit` = 'pair' WHERE `category` = 'shoes' OR lower(`section`) LIKE '%sock%' OR lower(`section`) LIKE '%tights%' OR lower(`section`) LIKE '%hosiery%' OR lower(`section`) LIKE '%glove%' OR lower(`section`) LIKE '%mitten%' OR lower(`section`) LIKE '%earring%';
