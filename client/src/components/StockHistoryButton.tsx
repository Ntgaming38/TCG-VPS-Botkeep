import { useState } from "react";
import { History } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";

type Product = { id: number; name: string; quantity: number };

function StockHistory({ id }: { id: number }) {
  const query = trpc.products.stockHistory.useQuery({ id });
  if (query.isError) return <p role="alert">{query.error.message} <button className="underline" onClick={() => void query.refetch()}>Thử lại</button></p>;
  if (!query.data) return <p role="status">{query.fetchStatus === "paused" ? "Cần kết nối mạng để xem lịch sử." : "Đang tải lịch sử…"}</p>;
  const { rows, currentQuantity, difference } = query.data;
  return <>
    <p className="font-medium">Tồn hiện tại: {currentQuantity}</p>
    {difference !== 0 && <p className="text-sm text-muted-foreground">Chênh lệch giữa tồn hiện tại và sổ mua/bán: {difference > 0 ? "+" : ""}{difference}.</p>}
    {rows.length === 0 ? <p>Chưa có giao dịch mua/bán.</p> : <ol className="max-h-[55vh] overflow-y-auto divide-y text-sm">
      {rows.map(row => <li key={row.kind + row.id} className="flex items-center justify-between gap-3 py-2">
        <div><a className="font-medium underline" href={`/${row.kind === "purchase" ? "mua-hang" : "ban-hang"}#order-${row.id}`}>{row.kind === "purchase" ? "Mua" : "Bán"} #{row.id}</a>
          <p className="text-xs text-muted-foreground">{row.date.toLocaleString("vi-VN", { timeZone: "Asia/Tokyo" })}</p></div>
        <div className="text-right tabular-nums"><strong>{row.change > 0 ? "+" : ""}{row.change}</strong>
          {difference === 0 && <p className="text-xs">Còn {row.balance}</p>}</div>
      </li>)}
    </ol>}
  </>;
}

export default function StockHistoryButton({ product }: { product: Product }) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button type="button" className="inline-flex items-center gap-1 px-1 font-medium underline underline-offset-2" aria-label={`Xem lịch sử tồn kho của ${product.name}, còn ${product.quantity}`}>{product.quantity}<History size={13} aria-hidden /></button></DialogTrigger>
    <DialogContent><DialogHeader><DialogTitle>Lịch sử tồn kho · {product.name}</DialogTitle><DialogDescription>Theo các đơn mua/bán hiện có, mới nhất trước. Thời gian theo giờ Nhật.</DialogDescription></DialogHeader>
      {open && <StockHistory id={product.id} />}
    </DialogContent>
  </Dialog>;
}
