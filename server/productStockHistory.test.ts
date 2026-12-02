import { expect, it } from "vitest";
import { productStockHistory } from "../shared/productStockHistory";

const date = new Date("2026-12-03T00:00:00Z");
it("orders tied purchases before sales and returns the newest balance first", () => {
  const result = productStockHistory(3, [
    { id: 1, date, kind: "sale", quantity: 2 },
    { id: 1, date, kind: "purchase", quantity: 5 },
  ]);
  expect(result.rows.map(row => [row.change, row.balance])).toEqual([[-2, 3], [5, 5]]);
  expect(result.difference).toBe(0);
});
it("reports unmatched legacy inventory even with no ledger", () => {
  expect(productStockHistory(4, [])).toEqual({ currentQuantity: 4, difference: 4, rows: [] });
});
