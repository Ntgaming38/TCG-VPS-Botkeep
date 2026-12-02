import { z } from "zod";

export const RESTORE_CHUNK_LENGTH = 256 * 1024;

const recordArray = z.array(z.record(z.string(), z.unknown()));

export const dataBackupRestoreSchema = z.object({
  formatVersion: z.literal("1.0"),
  exportedAt: z.string().min(1),
  scope: z.enum(["inventory", "purchases", "sales", "chyusen", "all"]),
  inventory: recordArray.optional(),
  purchases: recordArray.optional(),
  sales: recordArray.optional(),
  chyusen: z.object({
    entries: recordArray.optional(),
    sources: recordArray.optional(),
    notifications: recordArray.optional(),
    notificationSettings: z.record(z.string(), z.unknown()).optional(),
  }).optional(),
  shops: recordArray.optional(),
  saleLocations: recordArray.optional(),
  snkrShop: z.object({
    items: recordArray.optional(),
  }).optional(),
  trash: recordArray.optional(),
  reportBranding: z.record(z.string(), z.unknown()).nullish(),
  userProfile: z.record(z.string(), z.unknown()).nullish(),
  activityLogs: recordArray.optional(),
});

export type DataBackupRestorePayload = z.infer<typeof dataBackupRestoreSchema>;

const positiveId = z.number().int().positive();
const ledgerRow = z.object({
  id: positiveId, productId: positiveId, quantity: positiveId,
});
const money = z.union([z.number().finite(), z.string().regex(/^-?\d+(?:\.\d+)?$/)]);
const fullBackup = dataBackupRestoreSchema.extend({
  scope: z.literal("all"),
  inventory: z.array(z.object({
    id: positiveId, name: z.string().trim().min(1), type: z.enum(["card", "pack", "box", "junk_pack"]),
    quantity: z.number().int().nonnegative(), damagedQuantity: z.number().int().nonnegative().optional(),
  }).refine(p => (p.damagedQuantity ?? 0) <= p.quantity)),
  purchases: z.array(ledgerRow.extend({ price: money, totalPrice: money, purchaseDate: z.iso.datetime({ offset: true }) })),
  sales: z.array(ledgerRow.extend({ salePrice: money, totalRevenue: money, saleDate: z.iso.datetime({ offset: true }) })),
  chyusen: z.object({ entries: recordArray, sources: recordArray, notifications: recordArray }),
  shops: recordArray, saleLocations: recordArray, snkrShop: z.object({ items: recordArray }),
  trash: recordArray, activityLogs: recordArray,
}).superRefine((backup, ctx) => {
  const productIds = new Set(backup.inventory.map(row => row.id));
  for (const rows of [backup.inventory, backup.purchases, backup.sales]) {
    if (new Set(rows.map(row => row.id)).size !== rows.length)
      ctx.addIssue({ code: "custom", message: "Bản sao lưu có mã bản ghi trùng." });
  }
  if ([...backup.purchases, ...backup.sales].some(row => !productIds.has(row.productId)))
    ctx.addIssue({ code: "custom", message: "Giao dịch tham chiếu sản phẩm không có trong bản sao lưu." });
});

export function canOverwriteBackup(payload: DataBackupRestorePayload) {
  return fullBackup.safeParse(payload).success;
}

export function getDataBackupRestorePreview(payload: DataBackupRestorePayload) {
  return {
    exportedAt: payload.exportedAt,
    scope: payload.scope,
    inventoryCount: payload.inventory?.length || 0,
    purchaseCount: payload.purchases?.length || 0,
    saleCount: payload.sales?.length || 0,
    chyusenCount: payload.chyusen?.entries?.length || 0,
    shopCount: payload.shops?.length || 0,
    saleLocationCount: payload.saleLocations?.length || 0,
    snkrShopCount: payload.snkrShop?.items?.length || 0,
    trashCount: payload.trash?.length || 0,
  };
}
