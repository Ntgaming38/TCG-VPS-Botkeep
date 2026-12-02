import { describe, expect, it } from "vitest";
import { createDataBackupPayload } from "../shared/dataBackupExport";
import { canOverwriteBackup, RESTORE_CHUNK_LENGTH } from "../shared/dataBackupRestore";
import { consumeBackupUpload, discardUpload, stageBackupChunk } from "./backupUpload";

describe("chunked backup restore", () => {
  it("round-trips a full export with 2001 sales and over 8 MB through the upload protocol", () => {
    const saleDate = "2026-12-02T00:00:00Z";
    const sales = Array.from({ length: 2001 }, (_, i) => ({
      id: i + 1, productId: 1, quantity: 1, salePrice: "1200", totalRevenue: "1200",
      saleDate, note: "カード 🃏".repeat(800),
    }));
    const backup = createDataBackupPayload("all", {
      inventory: [{ id: 1, name: "Card", type: "card", quantity: 0 }],
      sales, chyusen: { entries: [], sources: [], notifications: [] },
    });
    const json = JSON.stringify(backup);
    expect(Buffer.byteLength(json)).toBeGreaterThan(8_000_000);
    const count = Math.ceil(json.length / RESTORE_CHUNK_LENGTH);
    for (let i = 0; i < count; i++) {
      stageBackupChunk(1, "large", i, json.slice(i * RESTORE_CHUNK_LENGTH, (i + 1) * RESTORE_CHUNK_LENGTH));
    }
    const restored = consumeBackupUpload(1, "large", count);
    expect(canOverwriteBackup(restored)).toBe(true);
    expect(restored).toEqual(backup);
    expect(() => consumeBackupUpload(1, "large", count)).toThrow();
  });

  it("isolates accounts and rejects missing parts while accepting identical retries", () => {
    stageBackupChunk(1, "test", 0, "{");
    stageBackupChunk(1, "test", 0, "{");
    expect(() => stageBackupChunk(1, "test", 2, "}")).toThrow();
    expect(() => consumeBackupUpload(2, "test", 1)).toThrow();
    expect(() => consumeBackupUpload(1, "test", 2)).toThrow();
    discardUpload(1, "test");
    expect(() => consumeBackupUpload(1, "test", 1)).toThrow();
  });
});
