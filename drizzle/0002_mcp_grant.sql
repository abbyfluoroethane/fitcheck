CREATE TABLE `mcp_grant` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_name` text NOT NULL,
	`redirect_uri` text NOT NULL,
	`subject` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	`last_used_at` text,
	`revoked_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `mcp_grant_token_hash_idx` ON `mcp_grant` (`token_hash`);