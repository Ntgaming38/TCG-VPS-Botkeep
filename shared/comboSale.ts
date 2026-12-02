import { z } from "zod";

const yen = z.number().int().min(0).max(999999999);
export const comboSaleSchema = z.object({
  requestId: z.uuid(),
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(100000) })).min(2).max(100)
    .refine(rows => new Set(rows.map(row => row.productId)).size === rows.length, "Mỗi sản phẩm chỉ được chọn một lần."),
  total: yen.positive(), fee: yen, shippingFee: yen, otherCost: yen,
  platform: z.enum(["snkrdunk", "mercari", "yahoo", "shop", "offline", "user", "other"]),
});

// Allocate whole yen by quantity. The largest remainders receive the spare yen.
export function allocateYen(total: number, quantities: number[]) {
  const units = quantities.reduce((sum, n) => sum + n, 0);
  const amounts = quantities.map(n => Math.floor(total * n / units));
  const remainder = total - amounts.reduce((sum, n) => sum + n, 0);
  const order = quantities.map((n, index) => ({ index, fraction: total * n % units }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const item of order.slice(0, remainder)) amounts[item.index]++;
  return amounts;
}
export type ComboSale = z.infer<typeof comboSaleSchema>;
