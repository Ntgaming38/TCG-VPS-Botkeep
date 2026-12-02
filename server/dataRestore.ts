import { shipmentSchema } from "../shared/shipping";
import { and, eq, sql } from "drizzle-orm";
import {
  activityLogs,
  backupRestoreHistory,
  chyusenEntries,
  chyusenNotifications,
  chyusenSources,
  products,
  purchases,
  reportBranding,
  saleLocations,
  sales,
  shops,
  snkrShopItems,
  trashItems,
  users,
} from "../drizzle/schema";
import { getDb } from "./db";
import { getTrashSnapshotId, parseTrashSnapshot } from "./trashSnapshot";
import { canOverwriteBackup, type DataBackupRestorePayload } from "@shared/dataBackupRestore";
import { saveReportBranding } from "./reportBranding";
import { updateChyusenNotificationSettings } from "./chyusenDb";

type BackupRow = Record<string, unknown>;

const productTypes = new Set(["card", "box", "pack", "junk_pack"]);
const purchaseTypes = new Set(["mua_le", "coc_5", "coc_10", "coc_30"]);
const purchaseStatuses = new Set(["paid", "received", "pending", "cancelled"]);
const salePlatforms = new Set(["snkrdunk", "mercari", "yahoo", "shop", "offline", "user", "other"]);
const productStatuses = new Set(["in_stock", "sold", "reserved", "traded", "damaged"]);

function asText(value: unknown, max = 10_000) {
  return typeof value === "string" ? value.slice(0, max) : null;
}

function asNumber(value: unknown, fallback = 0) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function asInteger(value: unknown, fallback = 0) {
  return Math.max(0, Math.trunc(asNumber(value, fallback)));
}

function asDate(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

// Match all exported business fields, preserving multiplicity for same-second transactions.
function consumeLedgerMatch(existing: BackupRow[], record: BackupRow) {
  const index = existing.findIndex(candidate => Object.entries(record).every(([key, value]) => {
    const current = candidate[key];
    if (value instanceof Date) return current instanceof Date && current.getTime() === value.getTime();
    if (key === "isDamaged") return Number(current ?? Boolean(asText(candidate.note)?.startsWith("[HÀNG HỎNG]"))) === value;
    if (["price", "totalPrice", "salePrice", "totalRevenue", "profit", "fee", "shippingFee", "otherCost"].includes(key))
      return asNumber(current) === asNumber(value);
    return current === value;
  }));
  if (index < 0) return false;
  existing.splice(index, 1);
  return true;
}

function backupProduct(row: BackupRow, userId: number) {
  const type = typeof row.type === "string" && productTypes.has(row.type) ? row.type : null;
  const name = asText(row.name, 255)?.trim();
  if (!name || !type) return null;
  const quantity = asInteger(row.quantity);
  const damagedQuantity = Math.min(quantity, asInteger(row.damagedQuantity));
  const status = typeof row.status === "string" && productStatuses.has(row.status) ? row.status : quantity === 0 ? "sold" : "in_stock";
  return {
    userId,
    name,
    type: type as "card" | "box" | "pack" | "junk_pack",
    imageZoom: String(asNumber(row.imageZoom, 1.12)),
    imagePositionX: String(asNumber(row.imagePositionX)),
    imagePositionY: String(asNumber(row.imagePositionY)),
    ...(row.createdAt ? { createdAt: asDate(row.createdAt) } : {}),
    series: asText(row.series, 100) || "Pokemon",
    setName: asText(row.setName, 255),
    image: asText(row.image),
    description: asText(row.description),
    cardNumber: asText(row.cardNumber, 50),
    language: asText(row.language, 20) || "Japanese",
    rarity: asText(row.rarity, 50),
    condition: asText(row.condition, 50) || "A",
    psaGrade: asText(row.psaGrade, 20),
    releaseDate: asText(row.releaseDate, 20),
    quantity,
    damagedQuantity,
    damageNote: asText(row.damageNote),
    buyPrice: String(asNumber(row.buyPrice)),
    marketPrice: String(asNumber(row.marketPrice)),
    snkrdunkUrl: asText(row.snkrdunkUrl),
    snkrdunkLastSyncedAt: row.snkrdunkLastSyncedAt ? asDate(row.snkrdunkLastSyncedAt) : null,
    sellPrice: String(asNumber(row.sellPrice)),
    status: status as "in_stock" | "sold" | "reserved" | "traded" | "damaged",
  };
}

export type BackupRestoreMode = "merge" | "overwrite";

type Database = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function wipeUserDataForRestore(db: Transaction, userId: number) {
  // Xóa theo thứ tự FK con -> cha; chỉ xóa dữ liệu của đúng tài khoản.
  await db.delete(purchases).where(eq(purchases.userId, userId));
  await db.delete(sales).where(eq(sales.userId, userId));
  await db.update(products).set({ snkrdunkUrl: sql`NULL` }).where(eq(products.userId, userId));
  await db.delete(products).where(eq(products.userId, userId));
  await db.delete(chyusenNotifications).where(eq(chyusenNotifications.userId, userId));
  await db.delete(chyusenSources).where(eq(chyusenSources.userId, userId));
  await db.delete(chyusenEntries).where(eq(chyusenEntries.userId, userId));
  await db.delete(snkrShopItems).where(eq(snkrShopItems.userId, userId));
  await db.delete(shops).where(eq(shops.userId, userId));
  await db.delete(saleLocations).where(eq(saleLocations.userId, userId));
  await db.delete(trashItems).where(eq(trashItems.userId, userId));
  await db.delete(reportBranding).where(eq(reportBranding.userId, userId));
}

export async function restoreDataBackup(
  userId: number,
  payload: DataBackupRestorePayload,
  sourceFileName = "Sao lưu TCG Manager.json",
  mode: BackupRestoreMode = "merge",
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  if (mode === "overwrite" && !canOverwriteBackup(payload)) throw new Error("Ghi đè yêu cầu bản sao lưu toàn bộ hợp lệ.");
  return db.transaction((tx) => applyBackup(tx, userId, payload, sourceFileName, mode));
}

async function applyBackup(db: Transaction, userId: number, payload: DataBackupRestorePayload, sourceFileName: string, mode: BackupRestoreMode) {
  const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update").limit(1);
  if (!owner) throw new Error("Không tìm thấy tài khoản người dùng.");
  if (mode === "overwrite") await wipeUserDataForRestore(db, userId);

  const productIdMap = new Map<number, number>();
  let restoredProducts = 0;
  let restoredPurchases = 0;
  let restoredSales = 0;
  let restoredChyusen = 0;
  let restoredSources = 0;
  const chyusenEntryIdMap = new Map<number, number>();
  const chyusenSourceIdMap = new Map<number, number>();

  const existingProducts = mode === "merge" ? await db.select({
    id: products.id, name: products.name, type: products.type, buyPrice: products.buyPrice,
  }).from(products).where(eq(products.userId, userId)) : [];
  for (const row of payload.inventory || []) {
    const product = backupProduct(row, userId);
    if (!product) continue;
    const matches = (item: (typeof existingProducts)[number]) =>
      item.name === product.name && item.type === product.type && Number(item.buyPrice) === Number(product.buyPrice);
    let index = existingProducts.findIndex(item => item.id === row.id && matches(item));
    if (index < 0) index = existingProducts.findIndex(matches);
    if (index >= 0) {
      const [{ id: productId }] = existingProducts.splice(index, 1);
      if (typeof row.id === "number") productIdMap.set(row.id, productId);
      continue;
    }
    const inserted = await db.insert(products).values(product);
    const nextId = inserted[0].insertId;
    if (typeof row.id === "number") productIdMap.set(row.id, nextId);
    restoredProducts += 1;
  }

  const existingPurchases = mode === "merge" ? await db.select().from(purchases).where(eq(purchases.userId, userId)) : [];
  const existingSales = mode === "merge" ? await db.select().from(sales).where(eq(sales.userId, userId)) : [];
  for (const row of payload.purchases || []) {
    const originalProductId = asInteger(row.productId, -1);
    const productId = productIdMap.get(originalProductId);
    if (!productId) continue;
    const purchaseDate = asDate(row.purchaseDate);
    const purchaseType = typeof row.purchaseType === "string" && purchaseTypes.has(row.purchaseType) ? row.purchaseType : "mua_le";
    const status = typeof row.status === "string" && purchaseStatuses.has(row.status) ? row.status : "received";
    const totalPrice = asNumber(row.totalPrice ?? row.price);
    const record = { userId, productId, shop: asText(row.shop, 255), purchaseType: purchaseType as "mua_le" | "coc_5" | "coc_10" | "coc_30", quantity: Math.max(1, asInteger(row.quantity, 1)), price: String(asNumber(row.price, totalPrice)), totalPrice: String(totalPrice), note: asText(row.note), status: status as "paid" | "received" | "pending" | "cancelled", purchaseDate, image: asText(row.image) };
    if (consumeLedgerMatch(existingPurchases, record)) continue;
    await db.insert(purchases).values({ ...record, ...(row.createdAt ? { createdAt: asDate(row.createdAt) } : {}) });
    restoredPurchases += 1;
  }

  for (const row of payload.sales || []) {
    const originalProductId = asInteger(row.productId, -1);
    const productId = productIdMap.get(originalProductId);
    if (!productId) continue;
    const saleDate = asDate(row.saleDate);
    const platform = typeof row.platform === "string" && salePlatforms.has(row.platform) ? row.platform : "other";
    const revenue = asNumber(row.totalRevenue ?? row.salePrice);
    const record = { userId, productId, comboId: asText(row.comboId, 36), quantity: Math.max(1, asInteger(row.quantity, 1)), salePrice: String(asNumber(row.salePrice, revenue)), totalRevenue: String(revenue), platform: platform as "snkrdunk" | "mercari" | "yahoo" | "shop" | "offline" | "user" | "other", fee: String(asNumber(row.fee)), shippingFee: String(asNumber(row.shippingFee)), otherCost: String(asNumber(row.otherCost)), profit: String(asNumber(row.profit)), note: asText(row.note), saleDate, image: asText(row.image), saleLocation: asText(row.saleLocation, 255), isDamaged: Number(row.isDamaged ?? Boolean(asText(row.note)?.startsWith("[HÀNG HỎNG]"))) };
    if (consumeLedgerMatch(existingSales, record)) continue;
    await db.insert(sales).values({ ...record, shipment: row.shipment == null ? null : shipmentSchema.parse(row.shipment), ...(row.createdAt ? { createdAt: asDate(row.createdAt) } : {}) });
    restoredSales += 1;
  }

  for (const row of payload.chyusen?.entries || []) {
    const title = asText(row.title, 255)?.trim() || asText(row.productName, 255)?.trim() || "Chyusen";
    const productName = asText(row.productName, 255)?.trim() || title;
    if (!title || !productName) continue;
    const sourceUrl = asText(row.sourceUrl);
    if (mode !== "overwrite") {
      const duplicate = await db.select({ id: chyusenEntries.id }).from(chyusenEntries).where(and(eq(chyusenEntries.userId, userId), eq(chyusenEntries.title, title), eq(chyusenEntries.productName, productName))).limit(1);
      if (duplicate[0]) {
        if (typeof row.id === "number") chyusenEntryIdMap.set(row.id, duplicate[0].id);
        continue;
      }
    }
    const inserted = await db.insert(chyusenEntries).values({ userId, title, productName, series: asText(row.series, 100) || "Pokemon", productType: (asText(row.productType, 20) || "other") as "card" | "box" | "pack" | "set" | "other", shop: asText(row.shop, 100) || "Khác", customShopName: asText(row.customShopName, 255), sourceUrl, externalProductId: asText(row.externalProductId, 255), imageUrl: asText(row.imageUrl), price: row.price == null ? null : String(asNumber(row.price)), quantityLimit: asText(row.quantityLimit, 100), applicationStart: row.applicationStart ? asDate(row.applicationStart) : null, applicationEnd: row.applicationEnd ? asDate(row.applicationEnd) : null, resultDate: row.resultDate ? asDate(row.resultDate) : null, pickupStart: row.pickupStart ? asDate(row.pickupStart) : null, pickupEnd: row.pickupEnd ? asDate(row.pickupEnd) : null, pickupNote: asText(row.pickupNote, 500), requirements: asText(row.requirements), applicationStatus: (asText(row.applicationStatus, 32) || "not_registered") as "not_registered" | "registered" | "cancelled" | "won" | "lost" | "not_participating", resultStatus: (asText(row.resultStatus, 32) || "pending") as "pending" | "won" | "lost" | "unknown", sourceTimezone: asText(row.sourceTimezone, 64) || "Asia/Tokyo", parserStatus: (asText(row.parserStatus, 32) || "manual") as "manual" | "partial" | "detected" | "unavailable", parserNote: asText(row.parserNote), fieldConfidence: typeof row.fieldConfidence === "string" ? row.fieldConfidence : row.fieldConfidence ? JSON.stringify(row.fieldConfidence) : null, sourceContentHash: asText(row.sourceContentHash, 64), lastCheckedAt: row.lastCheckedAt ? asDate(row.lastCheckedAt) : null, resultCheckedAt: row.resultCheckedAt ? asDate(row.resultCheckedAt) : null, purchaseCreatedAt: row.purchaseCreatedAt ? asDate(row.purchaseCreatedAt) : null, deletedAt: row.deletedAt ? asDate(row.deletedAt) : null });
    if (typeof row.id === "number") chyusenEntryIdMap.set(row.id, inserted[0].insertId);
    restoredChyusen += 1;
  }

  for (const row of payload.chyusen?.sources || []) {
    const sourceUrl = asText(row.sourceUrl, 2048)?.trim();
    if (!sourceUrl) continue;
    const existing = await db.select({ id: chyusenSources.id }).from(chyusenSources).where(and(eq(chyusenSources.userId, userId), eq(chyusenSources.sourceUrl, sourceUrl))).limit(1);
    if (existing[0]) {
      if (typeof row.id === "number") chyusenSourceIdMap.set(row.id, existing[0].id);
      continue;
    }
    const interval = [60, 180, 360, 720, 1440].includes(asInteger(row.checkIntervalMinutes, 360)) ? asInteger(row.checkIntervalMinutes, 360) : 360;
    const originalEntryId = typeof row.entryId === "number" ? Math.trunc(row.entryId) : -1;
    const sourceEntryId = chyusenEntryIdMap.get(originalEntryId);
    const [inserted] = await db.insert(chyusenSources).values({ userId, entryId: sourceEntryId || null, sourceUrl, label: asText(row.label, 255), isActive: asInteger(row.isActive, 1) ? 1 : 0, checkIntervalMinutes: interval, latestStatus: "monitoring" });
    if (typeof row.id === "number") chyusenSourceIdMap.set(row.id, inserted.insertId);
    restoredSources += 1;
  }

  const notificationSettings = payload.chyusen?.notificationSettings;
  if (notificationSettings) {
    const readBoolean = (key: string) => typeof notificationSettings[key] === "number" ? Boolean(notificationSettings[key]) : typeof notificationSettings[key] === "boolean" ? notificationSettings[key] : undefined;
    const deadlineHours = Array.isArray(notificationSettings.deadlineHours) ? notificationSettings.deadlineHours.filter((value): value is number => typeof value === "number") : undefined;
    await updateChyusenNotificationSettings(userId, { lotteryNew: readBoolean("lotteryNew"), lotteryExpiring: readBoolean("lotteryExpiring"), lotteryResult: readBoolean("lotteryResult"), lotteryChanged: readBoolean("lotteryChanged"), lotteryWon: readBoolean("lotteryWon"), lotteryLost: readBoolean("lotteryLost"), soundNewEnabled: readBoolean("soundNewEnabled"), soundUrgentEnabled: readBoolean("soundUrgentEnabled"), quietHoursEnabled: readBoolean("quietHoursEnabled"), deadlineHours, quietStart: asText(notificationSettings.quietStart, 5) || undefined, quietEnd: asText(notificationSettings.quietEnd, 5) || undefined }, db);
  }

  // Khôi phục thông báo Chyusen (bỏ qua key đã tồn tại để tránh trùng).
  let restoredNotifications = 0;
  for (const row of payload.chyusen?.notifications || []) {
    const notificationKey = asText(row.notificationKey, 255)?.trim();
    const title = asText(row.title, 255)?.trim() || "Thông báo Chyusen";
    const message = asText(row.message) || title;
    const type = asText(row.type, 64)?.trim() || "chyusen";
    if (!notificationKey) continue;
    const existing = await db.select({ id: chyusenNotifications.id }).from(chyusenNotifications).where(and(eq(chyusenNotifications.userId, userId), eq(chyusenNotifications.notificationKey, notificationKey))).limit(1);
    if (existing[0]) continue;
    const originalEntryId = typeof row.entryId === "number" ? Math.trunc(row.entryId) : -1;
    const priority = typeof row.priority === "string" && ["low", "medium", "high", "critical"].includes(row.priority) ? row.priority : "medium";
    await db.insert(chyusenNotifications).values({
      userId,
      entryId: chyusenEntryIdMap.get(originalEntryId) || null,
      sourceId: typeof row.sourceId === "number" ? chyusenSourceIdMap.get(row.sourceId) ?? null : null,
      type,
      notificationKey,
      title,
      message,
      category: asText(row.category, 32) || "chyusen",
      priority: priority as "low" | "medium" | "high" | "critical",
      link: asText(row.link, 2048),
      isRead: asInteger(row.isRead) ? 1 : 0,
      readAt: row.readAt ? asDate(row.readAt) : null,
      deletedAt: row.deletedAt ? asDate(row.deletedAt) : null,
    });
    restoredNotifications += 1;
  }

  // Cửa hàng mua (shops) — bỏ qua trùng theo tên.
  let restoredShops = 0;
  for (const row of payload.shops || []) {
    const name = asText(row.name, 255)?.trim();
    if (!name) continue;
    const existing = await db.select({ id: shops.id }).from(shops).where(and(eq(shops.userId, userId), eq(shops.name, name))).limit(1);
    if (existing[0]) continue;
    await db.insert(shops).values({ userId, name, location: asText(row.location, 255), note: asText(row.note), isPinned: asInteger(row.isPinned) ? 1 : 0 });
    restoredShops += 1;
  }

  // Nơi bán (sale_locations) — unique theo (userId, name) nên bắt buộc bỏ trùng.
  let restoredSaleLocations = 0;
  for (const row of payload.saleLocations || []) {
    const name = asText(row.name, 120)?.trim();
    if (!name) continue;
    const existing = await db.select({ id: saleLocations.id }).from(saleLocations).where(and(eq(saleLocations.userId, userId), eq(saleLocations.name, name))).limit(1);
    if (existing[0]) continue;
    await db.insert(saleLocations).values({ userId, name, isPinned: asInteger(row.isPinned) ? 1 : 0 });
    restoredSaleLocations += 1;
  }

  // Danh mục Shop SNKR — bỏ qua trùng theo sourceUrl.
  let restoredSnkrShop = 0;
  const snkrProductTypes = new Set(["card", "box", "pack"]);
  for (const row of payload.snkrShop?.items || []) {
    const sourceUrl = asText(row.sourceUrl, 2048)?.trim();
    const name = asText(row.name, 255)?.trim() || "Sản phẩm Shop SNKR";
    if (!sourceUrl) continue;
    const existing = await db.select({ id: snkrShopItems.id }).from(snkrShopItems).where(and(eq(snkrShopItems.userId, userId), eq(snkrShopItems.sourceUrl, sourceUrl))).limit(1);
    if (existing[0]) continue;
    const productType = typeof row.productType === "string" && snkrProductTypes.has(row.productType) ? row.productType : "box";
    await db.insert(snkrShopItems).values({
      userId,
      name,
      productType: productType as "card" | "box" | "pack",
      cardRank: asText(row.cardRank, 8),
      sourceUrl,
      sourceTitle: asText(row.sourceTitle, 500),
      imageUrl: asText(row.imageUrl, 2048),
      imageZoom: String(asNumber(row.imageZoom, 1.12) || 1.12),
      imagePositionX: String(asNumber(row.imagePositionX, 0)),
      imagePositionY: String(asNumber(row.imagePositionY, 0)),
      isPinned: asInteger(row.isPinned) ? 1 : 0,
      pinnedOrder: asInteger(row.pinnedOrder),
      currentPrice: String(asNumber(row.currentPrice, 0)),
      lastSyncedAt: row.lastSyncedAt ? asDate(row.lastSyncedAt) : null,
      lastSyncError: asText(row.lastSyncError, 1000),
    });
    restoredSnkrShop += 1;
  }

  // Backup identifiers refer to the exported database. Keep only validated data and
  // remap references through records that were imported for the current account.
  let restoredTrash = 0;
  for (const row of payload.trash || []) {
    const title = asText(row.title, 255)?.trim();
    if (!title || typeof row.entityType !== "string" || typeof row.snapshot !== "string" ||
        Buffer.byteLength(row.snapshot, "utf8") > 65_535) continue;
    const snapshot = parseTrashSnapshot(row.entityType, row.snapshot);
    if (!snapshot) continue;
    switch (snapshot.type) {
      case "purchase": {
        if (!snapshot.data.productDeleted) {
          const id = productIdMap.get(snapshot.data.product.id);
          if (!id) continue;
          snapshot.data.product.id = snapshot.data.purchase.productId = id;
        }
        break;
      }
      case "sale": {
        const id = productIdMap.get(snapshot.data.product.id);
        if (!id) continue;
        snapshot.data.product.id = snapshot.data.sale.productId = id;
        break;
      }
      case "source":
        snapshot.data.source.entryId = chyusenEntryIdMap.get(snapshot.data.source.entryId ?? 0) ?? null;
        break;
      case "chyusen":
        snapshot.data.imported = true;
        break;
      case "notification":
        snapshot.data.imported = true;
        snapshot.data.notification.entryId = chyusenEntryIdMap.get(snapshot.data.notification.entryId ?? 0) ?? null;
        snapshot.data.notification.sourceId = chyusenSourceIdMap.get(snapshot.data.notification.sourceId ?? 0) ?? null;
        break;
    }
    const serializedSnapshot = JSON.stringify(snapshot.data);
    if (Buffer.byteLength(serializedSnapshot, "utf8") > 65_535) continue;
    const existing = mode === "overwrite" ? [] : await db.select({ id: trashItems.id }).from(trashItems)
      .where(and(eq(trashItems.userId, userId), eq(trashItems.entityType, snapshot.type), eq(trashItems.title, title))).limit(1);
    if (existing[0]) continue;
    await db.insert(trashItems).values({
      userId,
      entityType: snapshot.type,
      entityId: getTrashSnapshotId(snapshot),
      title,
      snapshot: serializedSnapshot,
      deletedAt: row.deletedAt ? asDate(row.deletedAt) : new Date(),
    });
    restoredTrash += 1;
  }
  // Thương hiệu báo cáo PDF (màu nhấn + logo).
  let restoredBranding = false;
  if (payload.reportBranding && typeof payload.reportBranding === "object") {
    const accentRaw = typeof payload.reportBranding.accentColor === "string" ? payload.reportBranding.accentColor : undefined;
    const logoRaw = typeof payload.reportBranding.logoUrl === "string" ? payload.reportBranding.logoUrl : null;
    await saveReportBranding(userId, { accentColor: accentRaw, logoUrl: logoRaw }, db);
    restoredBranding = true;
  }

  // Hồ sơ người dùng (nickname, avatar, ngôn ngữ, tiền tệ).
  let restoredProfile = false;
  if (payload.userProfile && typeof payload.userProfile === "object") {
    const profile = payload.userProfile;
    const language = asText(profile.language, 10);
    const currency = asText(profile.currency, 10);
    await db.update(users).set({
      nickname: asText(profile.nickname, 60) || null,
      avatarUrl: typeof profile.avatarUrl === "string" ? profile.avatarUrl : null,
      avatarBorderColor: asText(profile.avatarBorderColor, 24),
      ...(language ? { language } : {}),
      ...(currency ? { currency } : {}),
    }).where(eq(users.id, userId));
    restoredProfile = true;
  }

  // Nhật ký hoạt động cũ — bỏ qua bản đã tồn tại (cùng action và thời điểm).
  let restoredActivityLogs = 0;
  for (const row of payload.activityLogs || []) {
    const action = asText(row.action, 100)?.trim();
    if (!action) continue;
    const createdAt = row.createdAt ? asDate(row.createdAt) : null;
    const existing = createdAt
      ? await db.select({ id: activityLogs.id }).from(activityLogs).where(and(eq(activityLogs.userId, userId), eq(activityLogs.action, action), eq(activityLogs.createdAt, createdAt))).limit(1)
      : [];
    if (existing[0]) continue;
    await db.insert(activityLogs).values({
      userId,
      action,
      description: asText(row.description),
      entityType: asText(row.entityType, 50),
      entityId: typeof row.entityId === "number" ? Math.trunc(row.entityId) : null,
      oldValue: asText(row.oldValue),
      newValue: asText(row.newValue),
      ...(createdAt ? { createdAt } : {}),
    });
    restoredActivityLogs += 1;
  }

  if (mode === "overwrite" && (
    restoredProducts !== payload.inventory?.length || restoredPurchases !== payload.purchases?.length ||
    restoredSales !== payload.sales?.length || restoredTrash !== payload.trash?.length ||
    restoredChyusen !== payload.chyusen?.entries?.length || restoredSources !== payload.chyusen?.sources?.length ||
    restoredNotifications !== payload.chyusen?.notifications?.length || restoredShops !== payload.shops?.length ||
    restoredSaleLocations !== payload.saleLocations?.length || restoredSnkrShop !== payload.snkrShop?.items?.length
  )) throw new Error("Bản sao lưu chứa bản ghi không thể khôi phục. Đã hủy ghi đè.");

  const summaryParts = [`${restoredProducts} sản phẩm`, `${restoredPurchases} mua`, `${restoredSales} bán`, `${restoredChyusen} Chyusen`, `${restoredSources} nguồn`];
  if (restoredNotifications) summaryParts.push(`${restoredNotifications} thông báo`);
  if (restoredShops) summaryParts.push(`${restoredShops} cửa hàng`);
  if (restoredSaleLocations) summaryParts.push(`${restoredSaleLocations} nơi bán`);
  if (restoredSnkrShop) summaryParts.push(`${restoredSnkrShop} Shop SNKR`);
  if (restoredTrash) summaryParts.push(`${restoredTrash} mục Thùng rác`);
  await db.insert(activityLogs).values({ userId, action: "backup_restored", description: `Khôi phục sao lưu (${mode === "overwrite" ? "ghi đè" : "gộp"}): ${summaryParts.join(", ")}.`, entityType: "backup" });
  await db.insert(backupRestoreHistory).values({ userId, sourceFileName: sourceFileName.slice(0, 255), scope: payload.scope, restoredProducts, restoredPurchases, restoredSales, restoredChyusen, restoredSources });
  return { restoredProducts, restoredPurchases, restoredSales, restoredChyusen, restoredSources, restoredNotifications, restoredShops, restoredSaleLocations, restoredSnkrShop, restoredTrash, restoredBranding, restoredProfile, restoredActivityLogs, mode };
}

