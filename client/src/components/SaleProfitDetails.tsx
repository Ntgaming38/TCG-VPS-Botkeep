import { formatSignedYen, formatYen } from "@shared/formatYen";
import { saleProfitBreakdown, type SaleDateFilterItem } from "@shared/salesDateFilter";

export default function SaleProfitDetails({ sale }: { sale: SaleDateFilterItem }) {
  const { revenue, costBasis, platformFee, shipping, other, profit } = saleProfitBreakdown(sale);
  const rows = [
    ["Tổng giá bán", revenue],
    ["Giá vốn khi bán", -costBasis],
    ["Phí sàn", -platformFee],
    ["Phí vận chuyển", -shipping],
    ["Chi phí khác", -other],
  ] as const;

  return (
    <details className="mt-3 border-t pt-2 text-sm">
      <summary className="cursor-pointer py-1 font-medium">Chi tiết lợi nhuận</summary>
      <dl className="mt-2 space-y-1">
        {rows.map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">{formatYen(amount || 0)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t pt-2 font-semibold">
          <dt>Lợi nhuận cuối cùng</dt>
          <dd className="tabular-nums">{formatSignedYen(profit)}</dd>
        </div>
      </dl>
    </details>
  );
}
