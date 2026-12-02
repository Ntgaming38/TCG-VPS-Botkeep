import { expect, it } from "vitest";
import { allocateYen, comboSaleSchema } from "../shared/comboSale";
it("allocates revenue and fees exactly, including the last yen", () => {
  expect(allocateYen(12000,[2,1])).toEqual([8000,4000]);
  expect(allocateYen(211,[2,1])).toEqual([141,70]);
  expect(allocateYen(1,[1,1,1])).toEqual([1,0,0]);
});
it("requires distinct products", () => {
  const sale = { requestId: crypto.randomUUID(), platform:"user", total:12000, fee:0, shippingFee:210, otherCost:0,
    items:[{productId:3,quantity:2},{productId:3,quantity:1}] };
  expect(comboSaleSchema.safeParse(sale).success).toBe(false);
  expect(comboSaleSchema.safeParse({...sale,items:[sale.items[0],{productId:5,quantity:1}]}).success).toBe(true);
});
