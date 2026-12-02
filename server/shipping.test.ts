import { expect, it } from "vitest";
import { groupShippingOrders, shipmentFields, type Shipment } from "../shared/shipping";

it("shares the newest shipment across combo lines and leaves unrelated sales untracked", () => {
  const shipment: Shipment = { status: "shipped", sendBy: null, carrier: "", trackingNumber: "JP123", updatedAt: "2026-12-03T01:00:00.000Z" };
  const line = { id: 1, comboId: "combo-a", productName: "A", quantity: 1, shipment };
  const orders = groupShippingOrders([line, { ...line, id: 2, shipment: { ...shipment, status: "pending", updatedAt: "2026-12-02T00:00:00.000Z" } }, { ...line, id: 3, comboId: null, shipment: null }]);
  expect(orders.map(o => [o.lines.length, o.shipment?.status])).toEqual([[2, "shipped"], [1, undefined]]);
  expect(shipmentFields.safeParse({ ...shipment, sendBy: "2026-02-31" }).success).toBe(false);
});
