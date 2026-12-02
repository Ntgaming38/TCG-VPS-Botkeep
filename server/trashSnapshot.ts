import { shipmentSchema } from "../shared/shipping";
import { z } from "zod";
import { chyusenEntries, chyusenNotifications, chyusenSources, products, purchases, sales } from "../drizzle/schema";

const id = z.number().int().positive().max(2_147_483_647);
const quantity = z.number().int().min(0).max(2_147_483_647);
const date = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const text = (limit = 10_000) => z.string().max(limit).nullish();
const decimal = (digits = 10) => z.union([z.string(), z.number()])
  .transform(String)
  .pipe(z.string().regex(new RegExp(`^-?\\d{1,${digits}}(?:\\.\\d{1,2})?$`)));

const product = z.object({
  id,
  name: z.string().trim().min(1).max(255),
  type: z.enum(products.type.enumValues).default("card"),
  series: text(100),
  setName: text(255),
  image: text(),
  imageZoom: decimal(2).optional(),
  imagePositionX: decimal(3).optional(),
  imagePositionY: decimal(3).optional(),
  description: text(),
  cardNumber: text(50),
  language: text(20),
  rarity: text(50),
  condition: text(50),
  psaGrade: text(20),
  releaseDate: text(20),
  quantity: quantity.optional(),
  damagedQuantity: quantity.optional(),
  damageNote: text(),
  buyPrice: decimal().nullish(),
  marketPrice: decimal().nullish(),
  sellPrice: decimal().nullish(),
  snkrdunkUrl: text(),
  snkrdunkLastSyncedAt: date.nullish(),
  status: z.enum(products.status.enumValues).optional(),
  createdAt: date.optional(),
  updatedAt: date.optional(),
});

const purchase = z.object({
  id,
  productId: id,
  shop: text(255),
  purchaseType: z.enum(purchases.purchaseType.enumValues).nullish(),
  quantity: id.optional(),
  price: decimal().default("0"),
  totalPrice: decimal().default("0"),
  note: text(),
  image: text(),
  status: z.enum(purchases.status.enumValues).nullish(),
  purchaseDate: date.optional(),
  createdAt: date.optional(),
});

const sale = z.object({
  shipment: shipmentSchema.nullish(),
  comboId: z.uuid().nullish(),
  isDamaged: z.union([z.literal(0), z.literal(1)]).nullish(),
  id,
  productId: id,
  quantity: id.optional(),
  salePrice: decimal().default("0"),
  totalRevenue: decimal().default("0"),
  platform: z.enum(sales.platform.enumValues).nullish(),
  saleLocation: text(255),
  fee: decimal().nullish(),
  shippingFee: decimal().nullish(),
  otherCost: decimal().nullish(),
  profit: decimal().nullish(),
  note: text(),
  image: text(),
  saleDate: date.optional(),
  createdAt: date.optional(),
});

const source = z.object({
  id,
  entryId: id.nullish(),
  sourceUrl: z.url({ protocol: /^https?$/ }).max(2048),
  label: text(255),
  isActive: z.literal([0, 1]).optional(),
  pausedByEntryDelete: z.literal([0, 1]).optional(),
  activeBeforeEntryDelete: z.literal([0, 1]).nullish(),
  latestStatus: z.enum(chyusenSources.latestStatus.enumValues).optional(),
  latestError: text(),
  contentHash: text(64),
  checkIntervalMinutes: z.literal([60, 180, 360, 720, 1440]).optional(),
  lastCheckedAt: date.nullish(),
  nextCheckAt: date.nullish(),
  failureCount: quantity.optional(),
  detectedCount: quantity.optional(),
  lastDetectedAt: date.nullish(),
  createdAt: date.optional(),
  updatedAt: date.optional(),
});

const entry = z.object({
  id,
  title: z.string().trim().min(1).max(255),
  productName: z.string().trim().min(1).max(255),
  series: text(100).transform((value) => value ?? undefined),
  productType: z.enum(chyusenEntries.productType.enumValues).optional(),
  shop: z.string().max(100).optional(),
  customShopName: text(255),
  sourceUrl: text(),
  externalProductId: text(255),
  imageUrl: text(),
  price: decimal().nullish(),
  quantityLimit: text(100),
  applicationStart: date.nullish(),
  applicationEnd: date.nullish(),
  resultDate: date.nullish(),
  pickupStart: date.nullish(),
  pickupEnd: date.nullish(),
  pickupNote: text(500),
  requirements: text(),
  applicationStatus: z.enum(chyusenEntries.applicationStatus.enumValues).optional(),
  resultStatus: z.enum(chyusenEntries.resultStatus.enumValues).optional(),
  sourceTimezone: z.string().max(64).optional(),
  parserStatus: z.enum(chyusenEntries.parserStatus.enumValues).optional(),
  parserNote: text(),
  fieldConfidence: text(),
  sourceContentHash: text(64),
  lastCheckedAt: date.nullish(),
  resultCheckedAt: date.nullish(),
  purchaseCreatedAt: date.nullish(),
  createdAt: date.optional(),
  updatedAt: date.optional(),
});

const notification = z.object({
  id,
  entryId: id.nullish(),
  sourceId: id.nullish(),
  notificationKey: z.string().min(1).max(255),
  type: z.string().min(1).max(64),
  title: z.string().min(1).max(255),
  message: z.string().max(10_000),
  category: z.string().max(32).optional(),
  priority: z.enum(chyusenNotifications.priority.enumValues).optional(),
  link: text(2048),
  isRead: z.literal([0, 1]).optional(),
  readAt: date.nullish(),
  createdAt: date.optional(),
});

const snapshotSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("product"), data: z.object({ product, purchases: z.array(purchase).default([]), sales: z.array(sale).default([]) }) }),
  z.object({ type: z.literal("purchase"), data: z.object({ product, purchase, productDeleted: z.boolean().default(false) }) }),
  z.object({ type: z.literal("sale"), data: z.object({ product, sale }) }),
  z.object({ type: z.literal("chyusen"), data: z.object({ entry, sources: z.array(source).default([]), imported: z.literal(true).optional() }) }),
  z.object({ type: z.literal("source"), data: z.object({ source }) }),
  z.object({ type: z.literal("notification"), data: z.object({ notification, imported: z.literal(true).optional() }) }),
]);

export type TrashSnapshot = z.infer<typeof snapshotSchema>;

export function parseTrashSnapshot(type: string, serialized: string): TrashSnapshot | undefined {
  let data: unknown;
  try {
    data = JSON.parse(serialized);
  } catch {
    return undefined;
  }
  const parsed = snapshotSchema.safeParse({ type, data });
  if (!parsed.success) return undefined;
  const snapshot = parsed.data;
  if (snapshot.type === "purchase" && snapshot.data.purchase.productId !== snapshot.data.product.id) return undefined;
  if (snapshot.type === "sale" && snapshot.data.sale.productId !== snapshot.data.product.id) return undefined;
  if (snapshot.type === "product" && [...snapshot.data.purchases, ...snapshot.data.sales]
    .some((transaction) => transaction.productId !== snapshot.data.product.id)) return undefined;
  if (snapshot.type === "chyusen" && snapshot.data.sources.some((row) => row.entryId !== snapshot.data.entry.id)) return undefined;
  return snapshot;
}

export function getTrashSnapshotId(snapshot: TrashSnapshot): number {
  switch (snapshot.type) {
    case "product": return snapshot.data.product.id;
    case "purchase": return snapshot.data.purchase.id;
    case "sale": return snapshot.data.sale.id;
    case "chyusen": return snapshot.data.imported ? 0 : snapshot.data.entry.id;
    case "source": return snapshot.data.source.id;
    case "notification": return snapshot.data.imported ? 0 : snapshot.data.notification.id;
  }
}
