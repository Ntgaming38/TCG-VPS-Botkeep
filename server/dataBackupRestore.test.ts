import { describe, expect, it } from "vitest";
import { dataBackupRestoreSchema, getDataBackupRestorePreview } from "@shared/dataBackupRestore";

describe("data backup restore", () => {
  it("chấp nhận bản sao lưu đúng phiên bản và tính số mục để xác nhận", () => {
    const payload = dataBackupRestoreSchema.parse({ formatVersion: "1.0", exportedAt: "2026-08-15T00:00:00.000Z", scope: "all", inventory: [{ id: 1 }], purchases: [{ id: 2 }], sales: [], chyusen: { entries: [{ id: 3 }] } });
    expect(getDataBackupRestorePreview(payload)).toMatchObject({ inventoryCount: 1, purchaseCount: 1, saleCount: 0, chyusenCount: 1 });
  });

  it("từ chối bản sao lưu không đúng phiên bản", () => {
    expect(() => dataBackupRestoreSchema.parse({ formatVersion: "2.0", exportedAt: "now", scope: "all" })).toThrow();
  });
});

import { canOverwriteBackup } from "@shared/dataBackupRestore";
import { createDataBackupPayload } from "@shared/dataBackupExport";

describe("ghi đè toàn bộ dữ liệu", () => {
  const full = {
    ...createDataBackupPayload("all", {}),
    chyusen: { entries: [], sources: [], notifications: [] },
  };
  it("chấp nhận bản xuất đầy đủ kể cả khi chưa có giao dịch", () => {
    expect(canOverwriteBackup(dataBackupRestoreSchema.parse(full))).toBe(true);
  });
  it("giữ phân biệt giữa mảng rỗng và phần bị thiếu", () => {
    const { sales, ...partial } = full;
    expect(canOverwriteBackup(dataBackupRestoreSchema.parse(partial))).toBe(false);
    expect(canOverwriteBackup(dataBackupRestoreSchema.parse({ ...full, scope: "inventory" }))).toBe(false);
  });
  it("từ chối giao dịch mồ côi và tồn kho không hợp lệ", () => {
    const purchase = { id: 2, productId: 1, quantity: 1, price: "30", totalPrice: "30", purchaseDate: "2026-01-01T00:00:00Z" };
    expect(canOverwriteBackup(dataBackupRestoreSchema.parse({ ...full, purchases: [purchase] }))).toBe(false);
    const product = { id: 1, name: "Test", type: "card", quantity: 1, damagedQuantity: 2 };
    expect(canOverwriteBackup(dataBackupRestoreSchema.parse({ ...full, inventory: [product] }))).toBe(false);
  });
});
