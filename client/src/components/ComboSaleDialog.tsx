import { useState } from "react";
import { SalePricingPreview } from "@/components/SalePricingPreview";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { comboSaleSchema, type ComboSale } from "@shared/comboSale";
import { formatSignedYen, formatYen } from "@shared/formatYen";
import { getSaleCostBasis } from "@shared/salePricing";

type Product = { id: number; name: string; quantity: number; damagedQuantity?: number | null; buyPrice: string | number | null };
const emptyMoney = { total: 0, fee: 0, shippingFee: 0, otherCost: 0 };
const labels = { total: "Tổng giá bán", fee: "Phí sàn", shippingFee: "Phí vận chuyển", otherCost: "Chi phí khác" };
const blankItems = () => [{ productId: 0, quantity: 1 }, { productId: 0, quantity: 1 }];
const available = (p: Product) => p.quantity - (p.damagedQuantity ?? 0);

export function ComboSaleDialog({ products, online, onSaved, cachedCost = false }: { products: Product[]; online: boolean; onSaved: () => void; cachedCost?: boolean }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(blankItems);
  const [money, setMoney] = useState(emptyMoney);
  const [platform, setPlatform] = useState<ComboSale["platform"]>("user");
  const [requestId, setRequestId] = useState("");
  const create = trpc.sales.createCombo.useMutation({
    onSuccess: ({ profit }) => {
      setOpen(false); setItems(blankItems()); setMoney(emptyMoney); setPlatform("user"); setRequestId("");
      onSaved(); toast.success(`Đã bán combo · Lợi nhuận ${formatSignedYen(profit)}`);
    },
    onError: error => toast.error(error.message),
  });
  const input = { requestId, items, platform, ...money };
  const selectedProducts = items.map(item => products.find(product => product.id === item.productId));
  const enough = items.every((item, index) => {
    const product = selectedProducts[index];
    return product && item.quantity <= available(product);
  });
  const costBasis = enough && comboSaleSchema.shape.items.safeParse(items).success
    ? getSaleCostBasis(items.map((item, index) => ({ buyPrice: selectedProducts[index]?.buyPrice, quantity: item.quantity })))
    : null;
  const { total, ...fees } = money;
  const update = (i: number, patch: Partial<(typeof items)[number]>) => setItems(items.map((item, j) => j === i ? { ...item, ...patch } : item));
  return <Dialog open={open} onOpenChange={next => {
    if (create.isPending) return;
    if (next && !requestId) setRequestId(crypto.randomUUID());
    setOpen(next);
  }}>
    <DialogTrigger asChild><Button variant="outline" disabled={!online}>Bán combo</Button></DialogTrigger>
    <DialogContent className="grid-cols-1 max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>Bán combo nhiều sản phẩm</DialogTitle></DialogHeader>
      <fieldset disabled={create.isPending} className="space-y-3">
        {items.map((item, i) => <div key={i} className="flex items-end gap-2">
          <label className="min-w-0 flex-1 text-sm">Sản phẩm {i + 1}
            <select className="block w-full rounded border bg-background p-2" value={item.productId} onChange={e => update(i, { productId: Number(e.target.value), quantity: 1 })}>
              <option value={0}>Chọn sản phẩm</option>
              {products.filter(p => available(p) > 0).map(p => <option key={p.id} value={p.id} disabled={items.some((r,j) => j !== i && r.productId === p.id)}>{p.name} · #{p.id} · còn {available(p)}</option>)}
            </select></label>
          <label className="w-16 text-sm">SL<Input type="number" min={1} value={item.quantity || ""} onChange={e => update(i, { quantity: Number(e.target.value) })}/></label>
          {items.length > 2 && <Button variant="ghost" onClick={() => setItems(items.filter((_,j) => j !== i))} aria-label={`Bỏ sản phẩm ${i+1}`}>Bỏ</Button>}
        </div>)}
        <Button variant="outline" disabled={items.length >= 100} onClick={() => setItems([...items, { productId: 0, quantity: 1 }])}>Thêm sản phẩm</Button>
        <label className="block text-sm">Kênh bán<select className="block w-full rounded border bg-background p-2" value={platform} onChange={e => setPlatform(e.target.value as ComboSale["platform"])}>
          {Object.entries({user:"Người dùng", snkrdunk:"SNKRDUNK", mercari:"Mercari", yahoo:"Yahoo Auction", shop:"Cửa hàng", offline:"Trực tiếp", other:"Khác"}).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
        </select></label>
        <div className="grid grid-cols-2 gap-2">{(Object.keys(labels) as (keyof typeof money)[]).map(key =>
          <label className="text-sm" key={key}>{labels[key]} (¥)<Input type="number" min={0} placeholder="0" value={money[key] || ""} onChange={e => setMoney({...money, [key]:Number(e.target.value)})}/></label>)}</div>
        <SalePricingPreview pricing={{ totalRevenue: total, ...fees }} costBasis={costBasis} cachedCost={cachedCost || !online} />
        <p className="text-xs text-muted-foreground">Doanh thu và phí được chia cho từng sản phẩm theo số lượng bán.</p>
        <Button disabled={!online || !enough || !comboSaleSchema.safeParse(input).success || create.isPending} onClick={() => create.mutate(input)}>{create.isPending ? "Đang lưu…" : "Lưu đơn combo"}</Button>
      </fieldset>
    </DialogContent>
  </Dialog>;
}

export function ComboDetails({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const query = trpc.sales.comboDetails.useQuery({ id }, { enabled: open, staleTime: 0 });
  const rows = query.data ?? [];
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button className="text-xs underline">Xem combo #{id.slice(0,8)}</button></DialogTrigger>
    <DialogContent><DialogHeader><DialogTitle>Combo #{id.slice(0,8)}</DialogTitle></DialogHeader>
      {query.isError ? <p role="alert">{query.error.message}</p> : query.isLoading ? <p>Đang tải…</p> : <>
        <ul className="max-h-[45vh] overflow-auto divide-y">{rows.map(row => <li key={row.id} className="flex justify-between gap-2 py-2"><span>{row.productName} × {row.quantity}</span><span>{formatYen(Number(row.totalRevenue))}</span></li>)}</ul>
        <p>Tổng giá bán: {formatYen(rows.reduce((s,r) => s+Number(r.totalRevenue),0))}</p>
        <p>Lợi nhuận toàn đơn: {formatSignedYen(rows.reduce((s,r) => s+Number(r.profit),0))}</p>
      </>}
    </DialogContent>
  </Dialog>;
}
