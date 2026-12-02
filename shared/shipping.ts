import { z } from "zod";

export const shipmentLabels = { pending: "Chờ gửi", shipped: "Đã gửi", delivered: "Đã giao" } as const;
export const shipmentFields = z.object({
  status: z.enum(["pending", "shipped", "delivered"]),
  carrier: z.string().trim().max(100),
  trackingNumber: z.string().trim().max(120),
  sendBy: z.iso.date().nullable(),
});
export const shipmentSchema = shipmentFields.extend({ updatedAt: z.iso.datetime() });
export type Shipment = z.infer<typeof shipmentSchema>;

type Sale = { id: number; comboId: string | null; productName: string | null; quantity: number; shipment: Shipment | null };
export function groupShippingOrders(rows: Sale[]) {
  const orders = new Map<string, { key: string; combo: boolean; lines: Sale[]; shipment: Shipment | null }>();
  for (const row of rows) {
    const key = row.comboId ?? String(row.id);
    const order = orders.get(key) ?? { key, combo: !!row.comboId, lines: [], shipment: null };
    order.lines.push(row);
    if (row.shipment && (!order.shipment || row.shipment.updatedAt > order.shipment.updatedAt)) order.shipment = row.shipment;
    orders.set(key, order);
  }
  return Array.from(orders.values());
}
