import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chyusenEntries, chyusenNotifications, chyusenSources, products, purchases, sales, trashItems, users } from "../drizzle/schema";

const dbMock = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./db", () => dbMock);

import { restoreTrashItem } from "./trashRestore";

const inserted: Array<{ table: unknown; values: unknown }> = [];
const updated: Array<{ table: unknown; values: unknown; predicate: SQL }> = [];
const records: unknown[][] = [];
const dialect = new MySqlDialect();

const tx = {
  select: vi.fn(() => ({
    from: (table: unknown) => ({
      where: () => ({
        for: () => {
          const rows = table === users ? [{ id: 1 }] : records.shift() ?? [];
          return Object.assign(Promise.resolve(rows), { limit: async () => rows });
        },
        limit: async () => records.shift() ?? [],
      }),
    }),
  })),
  insert: vi.fn((table: unknown) => ({
    values: async (values: unknown) => {
      inserted.push({ table, values });
      return [{ insertId: 101 }];
    },
  })),
  update: vi.fn((table: unknown) => ({
    set: (values: unknown) => ({
      where: async (predicate: SQL) => { updated.push({ table, values, predicate }); },
    }),
  })),
};
const transaction = vi.fn(async (callback: (executor: typeof tx) => Promise<unknown>) => callback(tx));

const product = { id: 18, name: "Pikachu", type: "card", userId: 1, quantity: 3, createdAt: "2026-01-01T00:00:00.000Z" };
const purchase = { id: 20, productId: 18, userId: 1, price: "100.00", totalPrice: "100.00" };
const sale = { id: 21, productId: 18, userId: 1, salePrice: "120.00", totalRevenue: "120.00" };

function activeItem(entityType: string, entityId: number, snapshot: unknown) {
  return { id: 71, entityType, entityId, title: "Bản ghi thử nghiệm", snapshot: JSON.stringify(snapshot) };
}

describe("trash restore", () => {
  beforeEach(() => {
    inserted.length = 0;
    updated.length = 0;
    records.length = 0;
    vi.clearAllMocks();
    dbMock.getDb.mockResolvedValue({ transaction });
  });

  it("uses the new product ID for dependent records and the authenticated owner for all inserts", async () => {
    records.push([activeItem("product", 18, { product, purchases: [purchase], sales: [sale] })]);
    await expect(restoreTrashItem(1, 71)).resolves.toMatchObject({ entityType: "product", restored: true });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(inserted).toEqual([
      { table: products, values: expect.objectContaining({ name: product.name, userId: 1 }) },
      { table: purchases, values: [expect.objectContaining({ productId: 101, userId: 1 })] },
      { table: sales, values: [expect.objectContaining({ productId: 101, userId: 1 })] },
    ]);
    expect(inserted[0].values).not.toHaveProperty("id");
    expect(updated[0].table).toBe(trashItems);
  });

  it.each([["purchase", purchase], ["sale", sale]] as const)(
    "updates an owned product when restoring a %s",
    async (type, row) => {
      records.push([activeItem(type, row.id, { [type]: row, product })], [{ id: product.id, quantity: 15, damagedQuantity: 2 }]);
      await restoreTrashItem(1, 71);
      expect(updated[0]).toMatchObject({ table: products, values: expect.objectContaining({ quantity: type === "sale" ? 14 : 16, damagedQuantity: 2 }) });
      expect(updated[0].values).not.toHaveProperty("userId");
      expect(dialect.sqlToQuery(updated[0].predicate)).toMatchObject({
        sql: expect.stringContaining("`products`.`userId`"),
        params: [product.id, 1],
      });
      expect(inserted).toHaveLength(1);
    }
  );

  it("keeps the trash item available when the matching owned product is unavailable", async () => {
    records.push([activeItem("sale", sale.id, { sale, product })], []);
    await expect(restoreTrashItem(1, 71)).rejects.toThrow("Sản phẩm liên quan");
    expect(updated).toEqual([]);
    expect(inserted).toEqual([]);
  });

  it("rejects a snapshot with missing required data before making changes", async () => {
    records.push([activeItem("product", product.id, { product: { id: product.id } })]);
    await expect(restoreTrashItem(1, 71)).rejects.toThrow("Dữ liệu trong Thùng rác không hợp lệ");
    expect(updated).toEqual([]);
    expect(inserted).toEqual([]);
  });

  it("restores a Chyusen and its paused sources from database ownership and state", async () => {
    const entry = { id: 18, title: "Chyusen Pikachu", productName: "Pikachu" };
    records.push([activeItem("chyusen", entry.id, { entry })], [{ id: entry.id }], [{ id: 30, activeBeforeEntryDelete: 0 }]);
    await restoreTrashItem(1, 71);
    expect(updated.map(({ table }) => table)).toEqual([chyusenEntries, chyusenNotifications, chyusenSources, trashItems]);
    expect(updated[2].values).toMatchObject({ isActive: 0, pausedByEntryDelete: 0 });
  });
});
