import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { groupShippingOrders, shipmentLabels, type Shipment } from "@shared/shipping";
import "../styles/lucian-hang-dang-giao.css";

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
  /* Lucian #039: sliding pill filter tabs — pill position follows the
     selected tab; arrow keys move the selection like the element does. */
  const tabDefs = (["all", ...statuses] as const).map(s => ({
    key: s,
    label: s === "all" ? "Tất cả" : shipmentLabels[s],
    count: orders.filter(o => o.shipment && (s === "all" || o.shipment.status === s)).length,
  }));
  const activeTab = tabDefs.findIndex(t => t.key === filter);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const placePillRef = useRef(() => {});
  placePillRef.current = () => {
    const btn = tabRefs.current[activeTab];
    const pill = pillRef.current;
    if (!btn || !pill) return;
    pill.style.setProperty("--x", `${btn.offsetLeft}px`);
    pill.style.setProperty("--w", `${btn.offsetWidth}px`);
  };
  useLayoutEffect(() => { placePillRef.current(); });
  useEffect(() => {
    const onResize = () => placePillRef.current();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
  const normalized = search.trim().toLocaleLowerCase();
  const visible = orders.filter(order => {
    if (adding ? !!order.shipment : !order.shipment) return false;
    if (!adding && filter !== "all" && filter !== order.shipment?.status) return false;
    return [order.key, ...order.lines.map(line => String(line.id)), orderName(order), order.shipment?.trackingNumber].join(" ").toLocaleLowerCase().includes(normalized);
  });
  return <main className="lx-hang-dang-giao mx-auto max-w-3xl space-y-4 p-4">
    <h1 className="page-title-rgb text-2xl font-bold">Quản lý hàng đang giao</h1>
    <Button variant={adding ? "outline" : "default"} onClick={() => { setAdding(!adding); setSearch(""); }}>
      {adding ? "Quay lại danh sách giao hàng" : "Thêm đơn giao hàng"}
    </Button>
    {adding ? <p>Chọn đơn bán cần giao.</p> : <div className="ux u039">
      <div
        className="u039-tabs"
        role="tablist"
        aria-label="Lọc trạng thái giao hàng"
        onKeyDown={e => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          const d = e.key === "ArrowRight" ? 1 : -1;
          const next = (activeTab + d + tabDefs.length) % tabDefs.length;
          setFilter(tabDefs[next].key);
          tabRefs.current[next]?.focus();
        }}
      >
        <span ref={pillRef} className="u039-pill" aria-hidden="true" />
        {tabDefs.map((t, i) => <button
          key={t.key}
          ref={el => { tabRefs.current[i] = el; }}
          className="u039-tab"
          type="button"
          role="tab"
          aria-selected={filter === t.key}
          tabIndex={filter === t.key ? 0 : -1}
          onClick={() => setFilter(t.key)}
        >
          {t.label} ({t.count})
        </button>)}
      </div>
    </div>}
    <Input aria-label="Tìm đơn" placeholder="Tìm tên sản phẩm, mã đơn, mã vận đơn" value={search} onChange={e => setSearch(e.target.value)} />
    {sales.isLoading ? <p>Đang tải đơn bán…</p> : sales.isError ? <Button variant="outline" onClick={() => sales.refetch()}>Tải lại danh sách</Button> :
      visible.length === 0 ? (search || filter !== "all" ? <p className="text-muted-foreground">Không tìm thấy đơn phù hợp.</p> : adding ? <p className="text-muted-foreground">Không còn đơn bán để thêm.</p> :
      /* Lucian #440: first-run empty state — heading + CTA carry the
         original "Chưa có đơn giao hàng…" copy into the demo's shape. */
      <div className="ux u440">
        <div className="u440-ill" aria-hidden="true">
          <svg className="u440-il" viewBox="0 0 160 120">
            <ellipse className="sh" cx="80" cy="116" rx="50" ry="5" />
            <path className="sp" d="M138 22l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8z" />
            <path className="sp" d="M20 40l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4z" />
            <path className="sp" d="M128 70l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" />
            <g className="fol">
              <path className="bk" d="M28 34a8 8 0 0 1 8-8h22a6 6 0 0 1 4.6 2.2l4.6 5.8H124a8 8 0 0 1 8 8v58a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8z" />
              <g className="doc"><rect className="p" x="50" y="24" width="60" height="58" rx="6" /><rect className="hd" x="57" y="31" width="20" height="5" rx="2.5" /><rect className="ln" x="57" y="42" width="44" height="3.5" rx="1.75" /><rect className="ln" x="57" y="50" width="36" height="3.5" rx="1.75" /></g>
              <path className="fr" d="M22 56a8 8 0 0 1 8-8h100a8 8 0 0 1 8 8.6l-4.4 44a8 8 0 0 1-8 7.4H34.4a8 8 0 0 1-8-7.4z" />
              <path className="fh" d="M30 48h100a8 8 0 0 1 8 8.6l-.3 3H22.1l-.1-3.6A8 8 0 0 1 30 48z" />
            </g>
          </svg>
        </div>
        <div className="u440-h"><b>Chưa có đơn giao hàng</b></div>
        <button type="button" className="u440-go" onClick={() => { setAdding(true); setSearch(""); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <span>Thêm đơn giao hàng</span>
        </button>
      </div>) :
      <div key={adding ? "add" : filter} className="lx-ship-list">
      {visible.map((order, i) => <article key={order.key} className="lx-ship-card space-y-2 rounded-lg border bg-card p-4 text-card-foreground" style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}>
        <div className="text-sm text-muted-foreground">{order.combo ? "Đơn combo" : "Đơn bán"} #{order.lines[0].id}</div>
        <h2 className="font-semibold">{orderName(order)}</h2>
        {order.shipment && <div className="space-y-1 text-sm"><strong>{shipmentLabels[order.shipment.status]}</strong>
          {order.shipment.sendBy && <p>Hạn gửi {order.shipment.sendBy} {order.shipment.status === "pending" && order.shipment.sendBy < today && <strong className="text-destructive"> · Quá hạn gửi</strong>}</p>}
          {order.shipment.carrier && <p>{order.shipment.carrier}</p>}
          {order.shipment.trackingNumber && <p className="break-all">Mã vận đơn {order.shipment.trackingNumber}</p>}
        </div>}
        <Button size="sm" variant="outline" onClick={() => edit(order)}>{adding ? "Chọn đơn" : "Cập nhật"}</Button>
      </article>)}
      </div>}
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
