import type { Shipment } from "../shared/shipping";
import { json, bigint, index, int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar, decimal } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  nickname: varchar("nickname", { length: 60 }),
  avatarUrl: text("avatarUrl"),
  avatarBorderColor: varchar("avatarBorderColor", { length: 24 }),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  language: varchar("language", { length: 10 }).default("vi"),
  currency: varchar("currency", { length: 10 }).default("JPY"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
  sessionVersion: int("sessionVersion").notNull().default(0),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const authCredentials = mysqlTable("auth_credentials", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const emailAuthChallenges = mysqlTable("email_auth_challenges", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  purpose: mysqlEnum("purpose", ["registration", "password_reset"]).notNull(),
  codeHash: varchar("codeHash", { length: 64 }).notNull(),
  name: varchar("name", { length: 100 }),
  passwordHash: varchar("passwordHash", { length: 255 }),
  rememberMe: int("rememberMe").notNull().default(0),
  expiresAt: timestamp("expiresAt").notNull(),
  attempts: int("attempts").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("email_auth_challenges_email_purpose_unique").on(table.email, table.purpose),
  index("email_auth_challenges_expiry_idx").on(table.expiresAt),
]);

export const loginEvents = mysqlTable("login_events", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  loginMethod: varchar("loginMethod", { length: 64 }),
  deviceLabel: varchar("deviceLabel", { length: 120 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("login_events_user_created_idx").on(table.userId, table.createdAt)]);

/** Per-user colors and logo for exported monthly PDF reports. */
export const reportBranding = mysqlTable("report_branding", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  accentColor: varchar("accentColor", { length: 24 }).notNull().default("#DC2626"),
  logoUrl: text("logoUrl"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [uniqueIndex("report_branding_user_unique").on(table.userId)]);

/** Audit history for user-confirmed data restores. */
export const backupRestoreHistory = mysqlTable("backup_restore_history", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  sourceFileName: varchar("sourceFileName", { length: 255 }).notNull(),
  scope: varchar("scope", { length: 32 }).notNull(),
  restoredProducts: int("restoredProducts").notNull().default(0),
  restoredPurchases: int("restoredPurchases").notNull().default(0),
  restoredSales: int("restoredSales").notNull().default(0),
  restoredChyusen: int("restoredChyusen").notNull().default(0),
  restoredSources: int("restoredSources").notNull().default(0),
  restoredAt: timestamp("restoredAt").defaultNow().notNull(),
}, (table) => [index("backup_restore_history_user_created_idx").on(table.userId, table.restoredAt)]);

/** Per-user configuration and task reference for scheduled private backups. */
export const autoBackupSettings = mysqlTable("auto_backup_settings", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  scheduleCronTaskUid: varchar("scheduleCronTaskUid", { length: 65 }).unique(),
  frequency: mysqlEnum("frequency", ["weekly", "monthly"]).notNull().default("weekly"),
  cronExpression: varchar("cronExpression", { length: 100 }).notNull().default("0 0 3 * * 0"),
  isEnabled: int("isEnabled").notNull().default(0),
  lastRunAt: timestamp("lastRunAt"),
  lastRunStatus: varchar("lastRunStatus", { length: 30 }),
  lastRunSummary: varchar("lastRunSummary", { length: 1000 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [uniqueIndex("auto_backup_settings_user_unique").on(table.userId), index("auto_backup_settings_task_idx").on(table.scheduleCronTaskUid)]);

/** Private JSON snapshots generated by manual or scheduled backup. */
export const backupArchives = mysqlTable("backup_archives", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  fileName: varchar("fileName", { length: 255 }).notNull(),
  storageKey: varchar("storageKey", { length: 512 }).notNull(),
  fileUrl: text("fileUrl").notNull(),
  fileSize: int("fileSize").notNull().default(0),
  source: mysqlEnum("source", ["scheduled", "manual"]).notNull().default("scheduled"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("backup_archives_user_created_idx").on(table.userId, table.createdAt)]);

/**
 * Products - central table for all items (Card, Box, Pack)
 */
export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  series: varchar("series", { length: 100 }).default("Pokemon"),
  setName: varchar("setName", { length: 255 }),
  type: mysqlEnum("type", ["card", "box", "pack", "junk_pack"]).notNull(),
  image: text("image"),
  /** Per-product display zoom, kept separate from global orientation defaults. */
  imageZoom: decimal("imageZoom", { precision: 4, scale: 2 }).default("1.12").notNull(),
  imagePositionX: decimal("imagePositionX", { precision: 5, scale: 2 }).default("0").notNull(),
  imagePositionY: decimal("imagePositionY", { precision: 5, scale: 2 }).default("0").notNull(),
  description: text("description"),
  // Card-specific fields
  cardNumber: varchar("cardNumber", { length: 50 }),
  language: varchar("language", { length: 20 }).default("Japanese"),
  rarity: varchar("rarity", { length: 50 }),
  condition: varchar("condition", { length: 50 }).default("A"),
  psaGrade: varchar("psaGrade", { length: 20 }),
  // Box-specific fields
  releaseDate: varchar("releaseDate", { length: 20 }),
  // Common fields
  quantity: int("quantity").default(0).notNull(),
  damagedQuantity: int("damagedQuantity").default(0).notNull(),
  damageNote: text("damageNote"),
  buyPrice: decimal("buyPrice", { precision: 12, scale: 2 }).default("0"),
  marketPrice: decimal("marketPrice", { precision: 12, scale: 2 }).default("0"),
  snkrdunkUrl: text("snkrdunkUrl"),
  snkrdunkLastSyncedAt: timestamp("snkrdunkLastSyncedAt"),
  sellPrice: decimal("sellPrice", { precision: 12, scale: 2 }).default("0"),
  status: mysqlEnum("status", ["in_stock", "sold", "reserved", "traded", "damaged"]).default("in_stock").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

/** Project-level automatic SNKRDUNK price synchronization configuration. */
export const marketplaceSyncConfig = mysqlTable("marketplace_sync_config", {
  id: int("id").autoincrement().primaryKey(),
  scheduleCronTaskUid: varchar("scheduleCronTaskUid", { length: 65 }).unique(),
  cronExpression: varchar("cronExpression", { length: 100 }).notNull().default("0 0 */6 * * *"),
  isEnabled: int("isEnabled").notNull().default(1),
  batchSize: int("batchSize").notNull().default(12),
  lastRunAt: timestamp("lastRunAt"),
  lastRunStatus: varchar("lastRunStatus", { length: 30 }),
  lastRunSummary: varchar("lastRunSummary", { length: 1000 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/** Per-user history of failed SNKRDUNK URLs, retained for later review and retry. */
export const marketplaceSyncErrors = mysqlTable("marketplace_sync_errors", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  productId: int("productId").notNull(),
  productName: varchar("productName", { length: 255 }).notNull(),
  sourceUrl: varchar("sourceUrl", { length: 2048 }).notNull(),
  cardRank: varchar("cardRank", { length: 8 }),
  errorMessage: varchar("errorMessage", { length: 1000 }).notNull(),
  occurredAt: timestamp("occurredAt").defaultNow().notNull(),
  resolvedAt: timestamp("resolvedAt"),
}, (table) => [
  index("marketplace_sync_errors_user_occurred_idx").on(table.userId, table.occurredAt),
  index("marketplace_sync_errors_user_product_resolved_idx").on(table.userId, table.productId, table.resolvedAt),
]);

export type MarketplaceSyncError = typeof marketplaceSyncErrors.$inferSelect;

/**
 * Shop SNKR is a private, standalone SNKRDUNK watchlist. It intentionally has
 * no relationship to products, purchases, sales, inventory, or financial totals.
 */
export const snkrShopItems = mysqlTable("snkr_shop_items", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  productType: mysqlEnum("productType", ["card", "box", "pack"]).notNull().default("box"),
  cardRank: varchar("cardRank", { length: 8 }),
  sourceUrl: varchar("sourceUrl", { length: 2048 }).notNull(),
  sourceTitle: varchar("sourceTitle", { length: 500 }),
  imageUrl: varchar("imageUrl", { length: 2048 }),
  /** Per-watch-item display zoom, scoped by userId through this row. */
  imageZoom: decimal("imageZoom", { precision: 4, scale: 2 }).default("1.12").notNull(),
  imagePositionX: decimal("imagePositionX", { precision: 5, scale: 2 }).default("0").notNull(),
  imagePositionY: decimal("imagePositionY", { precision: 5, scale: 2 }).default("0").notNull(),
  isPinned: int("isPinned").notNull().default(0),
  pinnedOrder: int("pinnedOrder").notNull().default(0),
  currentPrice: decimal("currentPrice", { precision: 12, scale: 2 }).notNull().default("0"),
  lastSyncedAt: timestamp("lastSyncedAt"),
  lastSyncError: varchar("lastSyncError", { length: 1000 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("snkr_shop_items_user_url_idx").on(table.userId),
  index("snkr_shop_items_user_updated_idx").on(table.userId, table.updatedAt),
  index("snkr_shop_items_user_pinned_idx").on(table.userId, table.isPinned, table.updatedAt),
]);

export type SnkrShopItem = typeof snkrShopItems.$inferSelect;
export type InsertSnkrShopItem = typeof snkrShopItems.$inferInsert;

/** Project-level schedule for the standalone Shop SNKR watchlist. */
export const snkrShopSyncConfig = mysqlTable("snkr_shop_sync_config", {
  id: int("id").autoincrement().primaryKey(),
  scheduleCronTaskUid: varchar("scheduleCronTaskUid", { length: 65 }).unique(),
  cronExpression: varchar("cronExpression", { length: 100 }).notNull().default("0 0 * * * *"),
  isEnabled: int("isEnabled").notNull().default(1),
  batchSize: int("batchSize").notNull().default(12),
  lastRunAt: timestamp("lastRunAt"),
  lastRunStatus: varchar("lastRunStatus", { length: 30 }),
  lastRunSummary: varchar("lastRunSummary", { length: 1000 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type SnkrShopSyncConfig = typeof snkrShopSyncConfig.$inferSelect;

/** Price observations recorded only for Shop SNKR watch items. */
export const snkrShopPriceHistory = mysqlTable("snkr_shop_price_history", {
  id: int("id").autoincrement().primaryKey(),
  itemId: int("itemId").notNull(),
  price: decimal("price", { precision: 12, scale: 2 }).notNull(),
  source: varchar("source", { length: 100 }).notNull().default("snkrdunk"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("snkr_shop_price_history_item_created_idx").on(table.itemId, table.createdAt, table.id),
]);

export type SnkrShopPriceHistory = typeof snkrShopPriceHistory.$inferSelect;

/**
 * Purchases - buy transaction history
 */
export const purchases = mysqlTable("purchases", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  productId: int("productId").notNull(),
  shop: varchar("shop", { length: 255 }),
  purchaseType: mysqlEnum("purchaseType", ["mua_le", "coc_5", "coc_10", "coc_30"]).default("mua_le"),
  quantity: int("quantity").notNull().default(1),
  price: decimal("price", { precision: 12, scale: 2 }).notNull(),
  totalPrice: decimal("totalPrice", { precision: 12, scale: 2 }).notNull(),
  note: text("note"),
  image: text("image"),
  status: mysqlEnum("status", ["paid", "received", "pending", "cancelled"]).default("received"),
  purchaseDate: timestamp("purchaseDate").defaultNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Purchase = typeof purchases.$inferSelect;
export type InsertPurchase = typeof purchases.$inferInsert;

/**
 * Sales - sell transaction history
 */
export const offlineSaleReceipts = mysqlTable("offline_sale_receipts", {
  userId: int("userId").notNull(),
  draftId: varchar("draftId", { length: 128 }).notNull(),
  profit: decimal("profit", { precision: 12, scale: 2 }).notNull(),
}, (t) => [uniqueIndex("offline_receipt_account_draft").on(t.userId, t.draftId)]);

export const sales = mysqlTable("sales", {
  shipment: json("shipment").$type<Shipment>(),
  comboId: varchar("comboId", { length: 36 }),
  isDamaged: int("isDamaged"),
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  productId: int("productId").notNull(),
  quantity: int("quantity").notNull().default(1),
  salePrice: decimal("salePrice", { precision: 12, scale: 2 }).notNull(),
  totalRevenue: decimal("totalRevenue", { precision: 12, scale: 2 }).notNull(),
  platform: mysqlEnum("platform", ["snkrdunk", "mercari", "yahoo", "shop", "offline", "user", "other"]).default("snkrdunk"),
  saleLocation: varchar("saleLocation", { length: 255 }),
  fee: decimal("fee", { precision: 12, scale: 2 }).default("0"),
  shippingFee: decimal("shippingFee", { precision: 12, scale: 2 }).default("0"),
  otherCost: decimal("otherCost", { precision: 12, scale: 2 }).default("0"),
  profit: decimal("profit", { precision: 12, scale: 2 }).default("0"),
  note: text("note"),
  image: text("image"),
  saleDate: timestamp("saleDate").defaultNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Sale = typeof sales.$inferSelect;
export type InsertSale = typeof sales.$inferInsert;

/**
 * Price History - track price changes over time
 */
export const priceHistory = mysqlTable("price_history", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  oldPrice: decimal("oldPrice", { precision: 12, scale: 2 }),
  newPrice: decimal("newPrice", { precision: 12, scale: 2 }).notNull(),
  source: varchar("source", { length: 100 }).default("manual"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("price_history_product_created_idx").on(table.productId, table.createdAt, table.id),
]);

export type PriceHistory = typeof priceHistory.$inferSelect;

/**
 * Shops - store/shop list for purchases
 */
export const shops = mysqlTable("shops", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  location: varchar("location", { length: 255 }),
  note: text("note"),
  isPinned: int("isPinned").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Shop = typeof shops.$inferSelect;
export type InsertShop = typeof shops.$inferInsert;

/** Per-user locations used when recording sales. */
export const saleLocations = mysqlTable("sale_locations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  isPinned: int("isPinned").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("sale_locations_user_name_unique").on(table.userId, table.name),
  index("sale_locations_user_idx").on(table.userId),
]);

export type SaleLocation = typeof saleLocations.$inferSelect;
export type InsertSaleLocation = typeof saleLocations.$inferInsert;

/**
 * Activity Logs - track all user actions
 */
export const activityLogs = mysqlTable("activity_logs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  action: varchar("action", { length: 100 }).notNull(),
  description: text("description"),
  entityType: varchar("entityType", { length: 50 }),
  entityId: int("entityId"),
  oldValue: text("oldValue"),
  newValue: text("newValue"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("activity_logs_user_created_idx").on(table.userId, table.createdAt, table.id),
]);

export type ActivityLog = typeof activityLogs.$inferSelect;

/** Snapshot dữ liệu đã xóa, dùng để hiển thị và khôi phục an toàn từ Thùng rác. */
export const trashItems = mysqlTable("trash_items", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  entityType: varchar("entityType", { length: 64 }).notNull(),
  entityId: int("entityId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  snapshot: text("snapshot").notNull(),
  deletedAt: timestamp("deletedAt").defaultNow().notNull(),
  restoredAt: timestamp("restoredAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("trash_items_user_deleted_idx").on(table.userId, table.deletedAt),
  index("trash_items_user_type_idx").on(table.userId, table.entityType),
]);

export type TrashItem = typeof trashItems.$inferSelect;

/** Per-user retention policy and scheduled task for automatic trash cleanup. */
export const trashAutoCleanupSettings = mysqlTable("trash_auto_cleanup_settings", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  scheduleCronTaskUid: varchar("scheduleCronTaskUid", { length: 65 }).unique(),
  cronExpression: varchar("cronExpression", { length: 100 }).notNull().default("0 0 18 * * *"),
  isEnabled: int("isEnabled").notNull().default(0),
  retentionDays: int("retentionDays").notNull().default(30),
  lastRunAt: timestamp("lastRunAt"),
  lastRunStatus: varchar("lastRunStatus", { length: 30 }),
  lastRunSummary: varchar("lastRunSummary", { length: 1000 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("trash_auto_cleanup_user_unique").on(table.userId),
  index("trash_auto_cleanup_task_idx").on(table.scheduleCronTaskUid),
]);

/**
 * Chyusen entries are always private to one user. Source information is retained
 * separately so a later public-page refresh never overwrites the saved entry
 * without the user's confirmation.
 */
export const chyusenEntries = mysqlTable("chyusen_entries", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  productName: varchar("productName", { length: 255 }).notNull(),
  series: varchar("series", { length: 100 }).default("Pokemon"),
  productType: mysqlEnum("productType", ["card", "box", "pack", "set", "other"]).default("other").notNull(),
  shop: varchar("shop", { length: 100 }).default("Khác"),
  customShopName: varchar("customShopName", { length: 255 }),
  sourceUrl: text("sourceUrl"),
  externalProductId: varchar("externalProductId", { length: 255 }),
  imageUrl: text("imageUrl"),
  price: decimal("price", { precision: 12, scale: 2 }),
  quantityLimit: varchar("quantityLimit", { length: 100 }),
  applicationStart: timestamp("applicationStart"),
  applicationEnd: timestamp("applicationEnd"),
  resultDate: timestamp("resultDate"),
  pickupStart: timestamp("pickupStart"),
  pickupEnd: timestamp("pickupEnd"),
  pickupNote: varchar("pickupNote", { length: 500 }),
  requirements: text("requirements"),
  applicationStatus: mysqlEnum("applicationStatus", ["not_registered", "registered", "cancelled", "won", "lost", "not_participating"]).default("not_registered").notNull(),
  resultStatus: mysqlEnum("resultStatus", ["pending", "won", "lost", "unknown"]).default("pending").notNull(),
  sourceTimezone: varchar("sourceTimezone", { length: 64 }).default("Asia/Tokyo").notNull(),
  parserStatus: mysqlEnum("parserStatus", ["manual", "partial", "detected", "unavailable"]).default("manual").notNull(),
  parserNote: text("parserNote"),
  fieldConfidence: text("fieldConfidence"),
  sourceContentHash: varchar("sourceContentHash", { length: 64 }),
  lastCheckedAt: timestamp("lastCheckedAt"),
  resultCheckedAt: timestamp("resultCheckedAt"),
  purchaseCreatedAt: timestamp("purchaseCreatedAt"),
  deletedAt: timestamp("deletedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("chyusen_entries_user_idx").on(table.userId),
  index("chyusen_entries_user_deleted_idx").on(table.userId, table.deletedAt),
  index("chyusen_entries_deadline_idx").on(table.applicationEnd),
  index("chyusen_entries_user_external_product_idx").on(table.userId, table.externalProductId),
]);

export type ChyusenEntry = typeof chyusenEntries.$inferSelect;
export type InsertChyusenEntry = typeof chyusenEntries.$inferInsert;

/** User-managed shop suggestions for manual Chyusen entries. */
export const chyusenShopSuggestions = mysqlTable("chyusen_shop_suggestions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  isPinned: int("isPinned").notNull().default(0),
  pinnedOrder: int("pinnedOrder").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("chyusen_shop_suggestions_user_name_unique").on(table.userId, table.name),
  index("chyusen_shop_suggestions_user_idx").on(table.userId),
]);

export type ChyusenShopSuggestion = typeof chyusenShopSuggestions.$inferSelect;

/** Public sources can be refreshed automatically, but are private to their owner. */
export const chyusenSources = mysqlTable("chyusen_sources", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  entryId: int("entryId"),
  sourceUrl: varchar("sourceUrl", { length: 2048 }).notNull(),
  label: varchar("label", { length: 255 }),
  isActive: int("isActive").default(1).notNull(),
  pausedByEntryDelete: int("pausedByEntryDelete").default(0).notNull(),
  activeBeforeEntryDelete: int("activeBeforeEntryDelete"),
  latestStatus: mysqlEnum("latestStatus", ["monitoring", "detected", "unavailable"]).default("monitoring").notNull(),
  latestError: text("latestError"),
  contentHash: varchar("contentHash", { length: 64 }),
  checkIntervalMinutes: int("checkIntervalMinutes").default(360).notNull(),
  lastCheckedAt: timestamp("lastCheckedAt"),
  nextCheckAt: timestamp("nextCheckAt"),
  failureCount: int("failureCount").default(0).notNull(),
  detectedCount: int("detectedCount").default(0).notNull(),
  lastDetectedAt: timestamp("lastDetectedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("chyusen_sources_user_url_idx").on(table.userId),
  index("chyusen_sources_active_idx").on(table.isActive),
]);

export type ChyusenSource = typeof chyusenSources.$inferSelect;

/** Immutable audit rows for public-source changes, retained independently from user-approved entry edits. */
export const chyusenSourceHistory = mysqlTable("chyusen_source_history", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  sourceId: int("sourceId").notNull(),
  entryId: int("entryId"),
  previousHash: varchar("previousHash", { length: 64 }),
  currentHash: varchar("currentHash", { length: 64 }).notNull(),
  changeType: mysqlEnum("changeType", ["content_changed", "first_seen", "unavailable"]).default("content_changed").notNull(),
  summary: text("summary"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("chyusen_source_history_source_hash_unique").on(table.sourceId, table.currentHash),
  index("chyusen_source_history_source_idx").on(table.sourceId),
  index("chyusen_source_history_user_idx").on(table.userId),
]);

export type ChyusenSourceHistory = typeof chyusenSourceHistory.$inferSelect;

/** Keeps a user-visible audit record of fields approved after a source refresh. */
export const chyusenHistory = mysqlTable("chyusen_history", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  entryId: int("entryId").notNull(),
  fieldName: varchar("fieldName", { length: 100 }).notNull(),
  oldValue: text("oldValue"),
  newValue: text("newValue"),
  changeSource: mysqlEnum("changeSource", ["manual", "source_refresh", "source_import"]).default("manual").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("chyusen_history_entry_idx").on(table.entryId),
  index("chyusen_history_user_idx").on(table.userId),
]);

export type ChyusenHistoryRecord = typeof chyusenHistory.$inferSelect;

/** In-app notices are idempotent through notificationKey and scoped to one user. */
export const chyusenNotifications = mysqlTable("chyusen_notifications", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  entryId: int("entryId"),
  sourceId: int("sourceId"),
  type: varchar("type", { length: 64 }).notNull(),
  notificationKey: varchar("notificationKey", { length: 255 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  category: varchar("category", { length: 32 }).default("chyusen").notNull(),
  priority: mysqlEnum("priority", ["low", "medium", "high", "critical"]).default("medium").notNull(),
  link: varchar("link", { length: 2048 }),
  isRead: int("isRead").default(0).notNull(),
  readAt: timestamp("readAt"),
  deletedAt: timestamp("deletedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("chyusen_notifications_user_key_unique").on(table.userId, table.notificationKey),
  index("chyusen_notifications_user_read_idx").on(table.userId, table.isRead),
  index("chyusen_notifications_user_category_idx").on(table.userId, table.category),
]);

export type ChyusenNotification = typeof chyusenNotifications.$inferSelect;

/** Per-user preferences for in-app Chyusen notifications. Push delivery remains opt-in. */
export const chyusenNotificationSettings = mysqlTable("chyusen_notification_settings", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  lotteryNew: int("lotteryNew").default(1).notNull(),
  lotteryExpiring: int("lotteryExpiring").default(1).notNull(),
  lotteryResult: int("lotteryResult").default(1).notNull(),
  lotteryChanged: int("lotteryChanged").default(1).notNull(),
  lotteryWon: int("lotteryWon").default(1).notNull(),
  lotteryLost: int("lotteryLost").default(1).notNull(),
  deadlineHoursJson: text("deadlineHoursJson").notNull(),
  pushEnabled: int("pushEnabled").default(0).notNull(),
  soundNewEnabled: int("soundNewEnabled").default(0).notNull(),
  soundUrgentEnabled: int("soundUrgentEnabled").default(0).notNull(),
  quietHoursEnabled: int("quietHoursEnabled").default(0).notNull(),
  quietStart: varchar("quietStart", { length: 5 }).default("22:00"),
  quietEnd: varchar("quietEnd", { length: 5 }).default("08:00"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("chyusen_notification_settings_user_unique").on(table.userId),
]);

export type ChyusenNotificationSettings = typeof chyusenNotificationSettings.$inferSelect;

/** Stores the task UID for the project-level hourly source monitor. */
export const chyusenMonitorConfig = mysqlTable("chyusen_monitor_config", {
  id: int("id").autoincrement().primaryKey(),
  scheduleCronTaskUid: varchar("scheduleCronTaskUid", { length: 65 }),
  cronExpression: varchar("cronExpression", { length: 64 }).default("0 0 * * * *"),
  isEnabled: int("isEnabled").default(1).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/**
 * Web Push (RFC 8291/8292) delivery for the installed PWA. One server-wide
 * VAPID keypair lives in push_config (generated lazily on first use, so no
 * env setup is required); each browser/device a user enables notifications
 * on registers one row in push_subscriptions, keyed by its push endpoint.
 */
export const pushConfig = mysqlTable("push_config", {
  id: int("id").autoincrement().primaryKey(),
  vapidPublicKey: varchar("vapidPublicKey", { length: 255 }).notNull(),
  /** EC private key as a JWK JSON string. Server-only; never exposed via API. */
  vapidPrivateKeyJwk: text("vapidPrivateKeyJwk").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PushConfig = typeof pushConfig.$inferSelect;

export const pushSubscriptions = mysqlTable("push_subscriptions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  endpoint: varchar("endpoint", { length: 2048 }).notNull(),
  p256dh: varchar("p256dh", { length: 255 }).notNull(),
  auth: varchar("auth", { length: 255 }).notNull(),
  userAgent: varchar("userAgent", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("push_subscriptions_endpoint_unique").on(table.endpoint),
  index("push_subscriptions_user_idx").on(table.userId),
]);

export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type InsertPushSubscription = typeof pushSubscriptions.$inferInsert;
