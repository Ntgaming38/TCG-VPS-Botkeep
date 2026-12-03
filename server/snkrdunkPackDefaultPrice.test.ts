import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isSnkrdunkPackDefaultPrice, SNKRDUNK_PACK_DEFAULT_PRICE_JPY } from "../shared/marketplaceAutoSync";

describe("Giá mặc định của link pack SNKRDUNK", () => {
  it("hằng số giá mặc định là ¥1,000", () => {
    expect(SNKRDUNK_PACK_DEFAULT_PRICE_JPY).toBe(1000);
  });

  it("pack trả đúng ¥1,000 được coi là giá mặc định — không dùng làm giá thị trường", () => {
    expect(isSnkrdunkPackDefaultPrice("pack", 1000)).toBe(true);
    expect(isSnkrdunkPackDefaultPrice("pack", "1000")).toBe(true);
  });

  it("pack có giá thấp hơn hoặc cao hơn ¥1,000 vẫn là giá thị trường thật", () => {
    expect(isSnkrdunkPackDefaultPrice("pack", 800)).toBe(false);
    expect(isSnkrdunkPackDefaultPrice("pack", 999)).toBe(false);
    expect(isSnkrdunkPackDefaultPrice("pack", 1001)).toBe(false);
    expect(isSnkrdunkPackDefaultPrice("pack", 1500)).toBe(false);
  });

  it("quy tắc chỉ áp dụng cho pack — box và card giá ¥1,000 vẫn hợp lệ", () => {
    expect(isSnkrdunkPackDefaultPrice("box", 1000)).toBe(false);
    expect(isSnkrdunkPackDefaultPrice("card", 1000)).toBe(false);
    expect(isSnkrdunkPackDefaultPrice(undefined, 1000)).toBe(false);
    expect(isSnkrdunkPackDefaultPrice(null, 1000)).toBe(false);
  });

  it("giá không hợp lệ không bao giờ bị coi là giá mặc định", () => {
    expect(isSnkrdunkPackDefaultPrice("pack", undefined)).toBe(false);
    expect(isSnkrdunkPackDefaultPrice("pack", null)).toBe(false);
    expect(isSnkrdunkPackDefaultPrice("pack", "abc")).toBe(false);
    expect(isSnkrdunkPackDefaultPrice("pack", 0)).toBe(false);
  });

  it("luồng đồng bộ giá để giá thị trường là 0 khi pack gặp giá mặc định", () => {
    const dbSource = readFileSync(new URL("./db.ts", import.meta.url), "utf8");
    expect(dbSource).toContain("isSnkrdunkPackDefaultPrice(product.type, result.price)");
    expect(dbSource).toContain('marketPrice: "0"');
  });
});
