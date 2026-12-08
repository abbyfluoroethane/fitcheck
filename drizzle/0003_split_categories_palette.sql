PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_item` (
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
	CONSTRAINT "item_category_check" CHECK("__new_item"."category" in ('tops', 'bottoms', 'dresses_skirts', 'outerwear', 'shoes', 'underwear', 'sleep_lounge', 'accessories')),
	CONSTRAINT "item_status_check" CHECK("__new_item"."status" in ('love', 'ok', 'rarely', 'donate'))
);
--> statement-breakpoint
-- The old category splits by section. Colors become palette keys (src/lib/shared/colors.ts).
-- A color that is not in the palette is cleared, and its text is kept at the end of the notes.
INSERT INTO `__new_item`("id", "category", "section", "name", "brand", "color", "color_secondary", "size", "fit", "status", "notes", "acquired_on", "archived_at", "created_at", "updated_at")
SELECT "id",
	CASE
		WHEN "category" <> 'underwear_accessories' THEN "category"
		WHEN lower("section") IN ('bags', 'belts, hats and scarves', 'belts', 'hats', 'scarves', 'jewelry', 'sunglasses') THEN 'accessories'
		WHEN lower("section") LIKE '%sleep%' OR lower("section") LIKE '%lounge%' OR lower("section") LIKE '%pajama%' THEN 'sleep_lounge'
		ELSE 'underwear'
	END,
	"section", "name", "brand",
	coalesce(CASE WHEN lower(trim(coalesce("color", ''))) IN ('black','white','gray','cream','beige','brown','red','burgundy','pink','orange','yellow','green','blue','navy','purple','multicolor') THEN lower(trim(coalesce("color", ''))) WHEN lower(trim(coalesce("color", ''))) = 'grey' THEN 'gray' ELSE NULL END, ''),
	CASE WHEN lower(trim(coalesce("color_secondary", ''))) IN ('black','white','gray','cream','beige','brown','red','burgundy','pink','orange','yellow','green','blue','navy','purple','multicolor') THEN lower(trim(coalesce("color_secondary", ''))) WHEN lower(trim(coalesce("color_secondary", ''))) = 'grey' THEN 'gray' ELSE NULL END,
	"size", "fit", "status",
	"notes"
		|| CASE WHEN trim("color") <> '' AND CASE WHEN lower(trim(coalesce("color", ''))) IN ('black','white','gray','cream','beige','brown','red','burgundy','pink','orange','yellow','green','blue','navy','purple','multicolor') THEN lower(trim(coalesce("color", ''))) WHEN lower(trim(coalesce("color", ''))) = 'grey' THEN 'gray' ELSE NULL END IS NULL THEN char(10) || 'Color was: ' || trim("color") ELSE '' END
		|| CASE WHEN trim(coalesce("color_secondary", '')) <> '' AND CASE WHEN lower(trim(coalesce("color_secondary", ''))) IN ('black','white','gray','cream','beige','brown','red','burgundy','pink','orange','yellow','green','blue','navy','purple','multicolor') THEN lower(trim(coalesce("color_secondary", ''))) WHEN lower(trim(coalesce("color_secondary", ''))) = 'grey' THEN 'gray' ELSE NULL END IS NULL THEN char(10) || 'Second color was: ' || trim("color_secondary") ELSE '' END,
	"acquired_on", "archived_at", "created_at", "updated_at"
FROM `item`;--> statement-breakpoint
DROP TABLE `item`;--> statement-breakpoint
ALTER TABLE `__new_item` RENAME TO `item`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `item_category_section_idx` ON `item` (`category`,`section`);--> statement-breakpoint
CREATE INDEX `item_status_idx` ON `item` (`status`);