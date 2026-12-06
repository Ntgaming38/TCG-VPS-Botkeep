import { formatSignedYen, formatYen } from "@shared/formatYen";
import { estimateSalePricing, type SalePricing } from "@shared/salePricing";

export function SalePricingPreview({
  pricing,
  costBasis,
  quantity,
  cachedCost = false,
}: {
  pricing: SalePricing;
  costBasis: number | null;
  quantity?: number;
  cachedCost?: boolean;
}) {
  const preview = estimateSalePricing(pricing, costBasis);
  const profit = preview?.profit ?? null;
  const profitColor = profit === null || profit === 0 ? "text-foreground" : profit > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400";
  const rows = [
    { label: "Thực nhận dự kiến", value: preview?.netRevenue, signed: false, amountClass: "text-base font-semibold" },
    { label: "Lãi dự kiến", value: profit, signed: true, amountClass: `text-base font-semibold ${profitColor}` },
    { label: "Giá vốn", value: preview?.costBasis, signed: false, amountClass: "font-medium" },
    { label: "Tổng phí", value: preview?.totalFees, signed: false, amountClass: "font-medium" },
  ];

  return (
    <section aria-label="Dự tính lợi nhuận" className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
      <h3 className="text-sm font-semibold">Dự tính lợi nhuận</h3>
      {preview ? (
        <>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
            <div className="col-span-2 min-w-0 rounded-lg bg-muted px-3 py-2">
              <dt className="text-xs text-muted-foreground">Tổng giá bán hòa vốn</dt>
              <dd className="text-lg font-bold tabular-nums [overflow-wrap:anywhere]">{preview.breakEven === null ? "—" : formatYen(preview.breakEven)}</dd>
            </div>
            {rows.map(({ label, value, signed, amountClass }) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className={`tabular-nums [overflow-wrap:anywhere] ${amountClass}`}>
                  {value == null ? "—" : signed ? formatSignedYen(value) : formatYen(value)}
                </dd>
              </div>
            ))}
          </dl>
          {costBasis === null && <p className="text-xs text-muted-foreground">Chọn đủ sản phẩm và số lượng còn trong kho để tính giá hòa vốn.</p>}
          {quantity !== undefined && quantity > 0 && pricing.totalRevenue > 0 && (
            <p className="text-xs text-muted-foreground">Giá bán/SP: {formatYen(Math.round(pricing.totalRevenue / quantity))}</p>
          )}
          {cachedCost && costBasis !== null && <p className="text-xs text-muted-foreground">Dự tính theo dữ liệu kho lưu trên thiết bị.</p>}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Kiểm tra lại tổng giá bán và các khoản phí.</p>
      )}
    </section>
  );
}
