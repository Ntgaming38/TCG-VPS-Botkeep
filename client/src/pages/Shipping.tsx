import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { groupShippingOrders, shipmentLabels, type Shipment } from "@shared/shipping";

type Order = ReturnType<typeof groupShippingOrders>[number];
type Status = Shipment["status"];
type Fields = Omit<Shipment, "updatedAt">;
const emptyFields: Fields = { status: "pending", carrier: "", trackingNumber: "", sendBy: null };
const statuses = Object.keys(shipmentLabels) as Status[];
const orderName = (order: Order) => order.lines.map(line => (line.productName || "Sản phẩm") + " × " + line.quantity).join(", ");

export default function Shipping() {
  const sales = trpc.sales.list.useQuery({});
  const utils = trpc.useUtils();
  const orders = useMemo(() => groupShippingOrders(sales.data ?? []), [sales.data]);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Order | null>(null);
  const [fields, setFields] = useState<Fields>(emptyFields);
  const shortcut = useRef(new URLSearchParams(window.location.search).get("don"));
  function edit(order: Order) {
    setEditing(order);
    setFields(order.shipment ?? emptyFields);
  }
  useEffect(() => {
    if (!sales.isSuccess || !shortcut.current) return;
    const id = Number(shortcut.current);
    shortcut.current = null;
    const order = orders.find(o => o.lines.some(line => line.id === id));
    if (order) edit(order);
    else toast.error("Không tìm thấy đơn bán.");
  }, [sales.isSuccess, orders]);
  const save = trpc.sales.saveShipment.useMutation({
    onSuccess: () => {
      void utils.sales.list.invalidate();
      void utils.sales.comboDetails.invalidate();
      setEditing(null);
      setFilter("all");
      setAdding(false);
      setSearch("");
      toast.success("Đã lưu thông tin giao hàng.");
    },
    onError: error => { toast.error(error.message); void sales.refetch(); },
  });
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
  const normalized = search.trim().toLocaleLowerCase();
  const visible = orders.filter(order => {
    if (adding ? !!order.shipment : !order.shipment) return false;
    if (!adding && filter !== "all" && filter !== order.shipment?.status) return false;
    return [order.key, ...order.lines.map(line => String(line.id)), orderName(order), order.shipment?.trackingNumber].join(" ").toLocaleLowerCase().includes(normalized);
  });
  return <main className="mx-auto max-w-3xl space-y-4 p-4">
    <h1 className="text-2xl font-bold">Quản lý hàng đang giao</h1>
    <Button variant={adding ? "outline" : "default"} onClick={() => { setAdding(!adding); setSearch(""); }}>
      {adding ? "Quay lại danh sách giao hàng" : "Thêm đơn giao hàng"}
    </Button>
    {adding ? <p>Chọn đơn bán cần giao.</p> : <div className="flex flex-wrap gap-2">
      {(["all", ...statuses] as const).map(s => <Button key={s} size="sm" aria-pressed={filter === s} variant={filter === s ? "default" : "outline"} onClick={() => setFilter(s)}>
        {s === "all" ? "Tất cả" : shipmentLabels[s]} ({orders.filter(o => o.shipment && (s === "all" || o.shipment.status === s)).length})
      </Button>)}
    </div>}
    <Input aria-label="Tìm đơn" placeholder="Tìm tên sản phẩm, mã đơn, mã vận đơn" value={search} onChange={e => setSearch(e.target.value)} />
    {sales.isLoading ? <p>Đang tải đơn bán…</p> : sales.isError ? <Button variant="outline" onClick={() => sales.refetch()}>Tải lại danh sách</Button> :
      visible.length === 0 ? <p className="text-muted-foreground">{search || filter !== "all" ? "Không tìm thấy đơn phù hợp." : adding ? "Không còn đơn bán để thêm." : "Chưa có đơn giao hàng. Chọn “Thêm đơn giao hàng” để bắt đầu."}</p> :
      visible.map(order => <article key={order.key} className="space-y-2 rounded-lg border bg-card p-4 text-card-foreground">
        <div className="text-sm text-muted-foreground">{order.combo ? "Đơn combo" : "Đơn bán"} #{order.lines[0].id}</div>
        <h2 className="font-semibold">{orderName(order)}</h2>
        {order.shipment && <div className="space-y-1 text-sm"><strong>{shipmentLabels[order.shipment.status]}</strong>
          {order.shipment.sendBy && <p>Hạn gửi {order.shipment.sendBy} {order.shipment.status === "pending" && order.shipment.sendBy < today && <strong className="text-destructive"> · Quá hạn gửi</strong>}</p>}
          {order.shipment.carrier && <p>{order.shipment.carrier}</p>}
          {order.shipment.trackingNumber && <p className="break-all">Mã vận đơn {order.shipment.trackingNumber}</p>}
        </div>}
        <Button size="sm" variant="outline" onClick={() => edit(order)}>{adding ? "Chọn đơn" : "Cập nhật"}</Button>
      </article>)}
    <Dialog open={!!editing} onOpenChange={open => { if (!open && !save.isPending) setEditing(null); }}>
      <DialogContent><DialogHeader><DialogTitle>{editing?.shipment ? "Cập nhật giao hàng" : "Thêm đơn giao hàng"}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (editing) save.mutate({ saleId: editing.lines[0].id, expected: editing.shipment?.updatedAt ?? null, fields }); }}>
          {editing && <p className="text-sm">{orderName(editing)}</p>}
          <label className="block">Trạng thái<select className="mt-1 block w-full rounded-md border bg-background p-2" value={fields.status} onChange={e => setFields({ ...fields, status: e.target.value as Status })}>
            {statuses.map(s => <option key={s} value={s}>{shipmentLabels[s]}</option>)}</select></label>
          <label className="block">Hạn gửi<Input type="date" value={fields.sendBy ?? ""} onChange={e => setFields({ ...fields, sendBy: e.target.value || null })} /></label>
          <label className="block">Đơn vị vận chuyển<Input maxLength={100} value={fields.carrier} onChange={e => setFields({ ...fields, carrier: e.target.value })} /></label>
          <label className="block">Mã vận đơn<Input maxLength={120} value={fields.trackingNumber} onChange={e => setFields({ ...fields, trackingNumber: e.target.value })} /></label>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Đang lưu…" : "Lưu giao hàng"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  </main>;
}
