CREATE TABLE `offline_sale_receipts` (
	`userId` int NOT NULL,
	`draftId` varchar(128) NOT NULL,
	`profit` decimal(12,2) NOT NULL,
	CONSTRAINT `offline_receipt_account_draft` UNIQUE(`userId`,`draftId`)
);
--> statement-breakpoint
ALTER TABLE `sales` ADD `isDamaged` int;