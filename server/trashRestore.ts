import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { chyusenEntries, chyusenNotifications, chyusenSources, products, purchases, sales, trashItems, users } from "../drizzle/schema";
import { getDb } from "./db";
import { getTrashSnapshotId, parseTrashSnapshot, type TrashSnapshot } from "./trashSnapshot";

type Database = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function adjustStock(db: Transaction, userId: number, id: number, delta: number, damagedDelta = 0) {
  const predicate = and(eq(products.id, id), eq(products.userId, userId));
  const [current] = await db.select().from(products).where(predicate).for("update").limit(1);
  if (!current) throw new Error("Sản phẩm liên quan không tồn tại trong tài khoản này.");
  const quantity = current.quantity + delta;
  const damagedQuantity = (current.damagedQuantity ?? 0) + damagedDelta;
  if (damagedQuantity < 0 || quantity < damagedQuantity) throw new Error("Tồn kho không đủ để khôi phục giao dịch.");
  const status = quantity === 0 ? "sold" : current.status === "sold" ? "in_stock" : current.status;
  await db.update(products).set({ quantity, damagedQuantity, status }).where(predicate);
  return id;
}

async function insertProduct(db: Transaction, userId: number, { id, ...product }: Extract<TrashSnapshot, { type: "product" }>["data"]["product"]) {
  const [result] = await db.insert(products).values({ ...product, userId });
  return result.insertId;
}

async function restoreRecords(db: Transaction, userId: number, snapshot: TrashSnapshot) {
  switch (snapshot.type) {
    case "product": {
      const productId = await insertProduct(db, userId, snapshot.data.product);
      const purchaseRows = snapshot.data.purchases.map(({ id, ...purchase }) => ({ ...purchase, userId, productId }));
      const saleRows = snapshot.data.sales.map(({ id, ...sale }) => ({ ...sale, userId, productId }));
      if (purchaseRows.length) await db.insert(purchases).values(purchaseRows);
      if (saleRows.length) await db.insert(sales).values(saleRows);
      break;
    }
    case "purchase": {
      const { id, ...purchase } = snapshot.data.purchase;
      const productId = snapshot.data.productDeleted
        ? await insertProduct(db, userId, snapshot.data.product)
        : await adjustStock(db, userId, snapshot.data.product.id, purchase.quantity ?? 1);
      await db.insert(purchases).values({ ...purchase, userId, productId });
      break;
    }
    case "sale": {
      const { id, ...sale } = snapshot.data.sale;
      const damaged = sale.isDamaged ?? Number(Boolean(sale.note?.startsWith("[HÀNG HỎNG]")));
      const delta = -(sale.quantity ?? 1);
      const productId = await adjustStock(db, userId, snapshot.data.product.id, delta, damaged ? delta : 0);
      await db.insert(sales).values({ ...sale, userId, productId });
      break;
    }
    case "chyusen": {
      const { id, ...entry } = snapshot.data.entry;
      if (snapshot.data.imported) {
        const [result] = await db.insert(chyusenEntries).values({ ...entry, userId, shop: entry.shop ?? "Khác" });
        for (const { id: sourceId, ...source } of snapshot.data.sources) {
          await db.insert(chyusenSources).values({ ...source, userId, entryId: result.insertId });
        }
        break;
      }
      const predicate = and(eq(chyusenEntries.id, id), eq(chyusenEntries.userId, userId), isNotNull(chyusenEntries.deletedAt));
      const [existing] = await db.select({ id: chyusenEntries.id }).from(chyusenEntries).where(predicate).for("update").limit(1);
      if (!existing) throw new Error("Chyusen liên quan không còn trong Thùng rác của tài khoản này.");
      await db.update(chyusenEntries).set({ deletedAt: null }).where(predicate);
      await db.update(chyusenNotifications).set({ deletedAt: null })
        .where(and(eq(chyusenNotifications.userId, userId), eq(chyusenNotifications.entryId, id)));
      const sourcesForEntry = and(eq(chyusenSources.userId, userId), eq(chyusenSources.entryId, id), eq(chyusenSources.pausedByEntryDelete, 1));
      const sources = await db.select().from(chyusenSources).where(sourcesForEntry).for("update");
      for (const source of sources) {
        const isActive = source.activeBeforeEntryDelete ?? 1;
        await db.update(chyusenSources).set({
          isActive,
          pausedByEntryDelete: 0,
          activeBeforeEntryDelete: null,
          nextCheckAt: isActive ? new Date() : source.nextCheckAt,
        }).where(and(sourcesForEntry, eq(chyusenSources.id, source.id)));
      }
      break;
    }
    case "source": {
      const { id, entryId, ...source } = snapshot.data.source;
      const [entry] = entryId
        ? await db.select({ id: chyusenEntries.id }).from(chyusenEntries)
          .where(and(eq(chyusenEntries.id, entryId), eq(chyusenEntries.userId, userId))).limit(1)
        : [];
      await db.insert(chyusenSources).values({ ...source, userId, entryId: entry?.id ?? null });
      break;
    }
    case "notification": {
      const { id, entryId, sourceId, ...notification } = snapshot.data.notification;
      if (snapshot.data.imported) {
        const [entry] = entryId
          ? await db.select({ id: chyusenEntries.id }).from(chyusenEntries)
            .where(and(eq(chyusenEntries.id, entryId), eq(chyusenEntries.userId, userId))).limit(1)
          : [];
        const [source] = sourceId
          ? await db.select({ id: chyusenSources.id }).from(chyusenSources)
            .where(and(eq(chyusenSources.id, sourceId), eq(chyusenSources.userId, userId))).limit(1)
          : [];
        const [existing] = await db.select({ id: chyusenNotifications.id }).from(chyusenNotifications)
          .where(and(eq(chyusenNotifications.userId, userId), eq(chyusenNotifications.notificationKey, notification.notificationKey))).limit(1);
        if (existing) {
          await db.update(chyusenNotifications).set({ deletedAt: null })
            .where(and(eq(chyusenNotifications.userId, userId), eq(chyusenNotifications.id, existing.id)));
        } else {
          await db.insert(chyusenNotifications).values({ ...notification, userId, entryId: entry?.id ?? null, sourceId: source?.id ?? null });
        }
        break;
      }
      const predicate = and(eq(chyusenNotifications.id, id), eq(chyusenNotifications.userId, userId), isNotNull(chyusenNotifications.deletedAt));
      const [existing] = await db.select({ id: chyusenNotifications.id }).from(chyusenNotifications).where(predicate).for("update").limit(1);
      if (!existing) throw new Error("Thông báo liên quan không còn trong Thùng rác của tài khoản này.");
      await db.update(chyusenNotifications).set({ deletedAt: null }).where(predicate);
      break;
    }
  }
}

export async function restoreTrashItem(userId: number, trashId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
    const predicate = and(eq(trashItems.id, trashId), eq(trashItems.userId, userId), isNull(trashItems.restoredAt));
    const [item] = await tx.select().from(trashItems).where(predicate).for("update").limit(1);
    if (!item) throw new Error("Mục Thùng rác không tồn tại hoặc đã được khôi phục.");
    const snapshot = parseTrashSnapshot(item.entityType, item.snapshot);
    if (!snapshot || getTrashSnapshotId(snapshot) !== item.entityId) throw new Error("Dữ liệu trong Thùng rác không hợp lệ.");

    await restoreRecords(tx, userId, snapshot);
    await tx.update(trashItems).set({ restoredAt: new Date() }).where(predicate);
    return { id: item.id, entityType: snapshot.type, title: item.title, restored: true };
  });
}
