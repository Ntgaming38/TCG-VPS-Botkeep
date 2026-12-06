import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CircleAlert,
  PackageOpen,
  Pencil,
  Plus,
  Search,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { trpc } from "@/lib/trpc";
import {
  groupShippingOrders,
  shipmentLabels,
  type Shipment,
} from "@shared/shipping";
import "../styles/shipping.css";

type Order = ReturnType<typeof groupShippingOrders>[number];
type Status = Shipment["status"];
type Filter = Status | "all";
type Fields = Omit<Shipment, "updatedAt">;

const emptyFields: Fields = {
  status: "pending",
  carrier: "",
  trackingNumber: "",
  sendBy: null,
};
const statuses = Object.keys(shipmentLabels) as Status[];
const filters = ["all", ...statuses] as const;
const orderName = (order: Order) =>
  order.lines
    .map(line => (line.productName || "Sản phẩm") + " × " + line.quantity)
    .join(", ");

export default function Shipping() {
  const sales = trpc.sales.list.useQuery({});
  const utils = trpc.useUtils();
  const orders = useMemo(
    () => groupShippingOrders(sales.data ?? []),
    [sales.data]
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Order | null>(null);
  const [fields, setFields] = useState<Fields>(emptyFields);
  const shortcut = useRef(
    new URLSearchParams(window.location.search).get("don")
  );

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
    onError: error => {
      toast.error(error.message);
      void sales.refetch();
    },
  });

  const counts = { all: 0, pending: 0, shipped: 0, delivered: 0 };
  for (const { shipment } of orders) {
    if (shipment) {
      counts.all++;
      counts[shipment.status]++;
    }
  }

  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Tokyo",
  });
  const normalized = search.trim().toLocaleLowerCase();
  const visible = orders.filter(order => {
    if (adding ? !!order.shipment : !order.shipment) return false;
    if (!adding && filter !== "all" && filter !== order.shipment?.status)
      return false;
    return [
      order.key,
      ...order.lines.map(line => String(line.id)),
      orderName(order),
      order.shipment?.trackingNumber,
    ]
      .join(" ")
      .toLocaleLowerCase()
      .includes(normalized);
  });

  const searchField = (
    <div className="relative">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        aria-label="Tìm đơn"
        placeholder="Tên, mã đơn, mã vận đơn"
        className="h-11 rounded-xl bg-card pl-9"
        value={search}
        onChange={event => setSearch(event.target.value)}
      />
    </div>
  );

  let results;
  if (sales.isLoading) {
    results = (
      <div className="grid gap-3" role="status">
        <span className="sr-only">Đang tải đơn bán…</span>
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
      </div>
    );
  } else if (sales.isError) {
    results = (
      <div className="grid justify-items-center gap-3 rounded-2xl border bg-card p-6 text-center">
        <p role="alert">Không tải được danh sách đơn bán.</p>
        <Button variant="outline" onClick={() => sales.refetch()}>
          Tải lại danh sách
        </Button>
      </div>
    );
  } else if (visible.length === 0) {
    results = (
      <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed bg-card px-4 py-10 text-center">
        <PackageOpen
          aria-hidden="true"
          className="size-8 text-muted-foreground"
        />
        <p className="text-sm font-medium">
          {normalized
            ? "Không tìm thấy đơn phù hợp."
            : adding
              ? "Không còn đơn bán để thêm."
              : filter !== "all"
                ? "Chưa có đơn ở trạng thái này."
                : "Chưa có đơn giao hàng."}
        </p>
      </div>
    );
  } else {
    results = (
      <div className="grid gap-3">
        {visible.map(order => {
          const { shipment } = order;
          const overdue =
            shipment?.status === "pending" &&
            shipment.sendBy &&
            shipment.sendBy < today;
          return (
            <article
              key={order.key}
              className="min-w-0 rounded-2xl border bg-card p-4 text-card-foreground shadow-xs sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {order.combo ? "Đơn combo" : "Đơn bán"} #{order.lines[0].id}
                </p>
                {shipment && (
                  <span
                    className="shipping-status"
                    data-status={shipment.status}
                  >
                    {shipmentLabels[shipment.status]}
                  </span>
                )}
              </div>
              <h2 className="mt-2 font-semibold [overflow-wrap:anywhere]">
                {orderName(order)}
              </h2>
              {shipment &&
                (shipment.sendBy ||
                  shipment.carrier ||
                  shipment.trackingNumber) && (
                  <dl className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-muted/65 px-3 py-3 text-sm sm:grid-cols-3">
                    {shipment.sendBy && (
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">
                          Hạn gửi
                        </dt>
                        <dd className="mt-0.5 font-medium">
                          <time dateTime={shipment.sendBy}>
                            {shipment.sendBy}
                          </time>
                        </dd>
                      </div>
                    )}
                    {shipment.carrier && (
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">
                          Đơn vị vận chuyển
                        </dt>
                        <dd className="mt-0.5 font-medium [overflow-wrap:anywhere]">
                          {shipment.carrier}
                        </dd>
                      </div>
                    )}
                    {shipment.trackingNumber && (
                      <div className="col-span-2 min-w-0 sm:col-span-1">
                        <dt className="text-xs text-muted-foreground">
                          Mã vận đơn
                        </dt>
                        <dd className="mt-0.5 font-medium [overflow-wrap:anywhere]">
                          {shipment.trackingNumber}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                {overdue && (
                  <span className="shipping-overdue mr-auto inline-flex items-center gap-1.5 text-xs font-semibold">
                    <CircleAlert aria-hidden="true" className="size-4" />
                    Quá hạn gửi
                  </span>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-lg"
                  onClick={() => edit(order)}
                >
                  {adding ? (
                    <Plus aria-hidden="true" />
                  ) : (
                    <Pencil aria-hidden="true" />
                  )}
                  {adding ? "Chọn đơn" : "Cập nhật"}
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <section
      aria-labelledby="shipping-title"
      className="shipping-page mx-auto w-full max-w-4xl space-y-4 px-4 py-5 sm:space-y-5 sm:px-6 sm:py-7"
    >
      <header className="shipping-header flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="shipping-header-icon grid size-10 shrink-0 place-items-center rounded-xl">
            <Truck aria-hidden="true" className="size-5" />
          </span>
          <h1
            id="shipping-title"
            className="page-title-rgb text-xl leading-tight font-bold sm:text-2xl"
          >
            Quản lý hàng đang giao
          </h1>
        </div>
        <Button
          className="h-10 w-full rounded-xl sm:w-auto"
          variant={adding ? "outline" : "default"}
          onClick={() => {
            setAdding(!adding);
            setSearch("");
          }}
        >
          {adding ? (
            <ArrowLeft aria-hidden="true" />
          ) : (
            <Plus aria-hidden="true" />
          )}
          {adding ? "Quay lại danh sách giao hàng" : "Thêm đơn giao hàng"}
        </Button>
      </header>

      {adding ? (
        <section className="space-y-3" aria-labelledby="shipping-add-title">
          <h2 id="shipping-add-title" className="text-sm font-semibold">
            Chọn đơn bán cần giao
          </h2>
          {searchField}
          {results}
        </section>
      ) : (
        <Tabs
          value={filter}
          onValueChange={value => setFilter(value as Filter)}
          className="gap-3"
        >
          <TabsList
            className="shipping-filters"
            aria-label="Lọc trạng thái giao hàng"
          >
            {filters.map(key => (
              <TabsTrigger key={key} value={key} className="shipping-filter">
                <span>{key === "all" ? "Tất cả" : shipmentLabels[key]}</span>
                <span className="shipping-filter-count">
                  {sales.data ? counts[key] : "–"}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          {searchField}
          <TabsContent value={filter}>{results}</TabsContent>
        </Tabs>
      )}

      <Dialog
        open={!!editing}
        onOpenChange={open => {
          if (!open && !save.isPending) setEditing(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing?.shipment ? "Cập nhật giao hàng" : "Thêm đơn giao hàng"}
            </DialogTitle>
            {editing && (
              <DialogDescription className="[overflow-wrap:anywhere]">
                {orderName(editing)}
              </DialogDescription>
            )}
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={event => {
              event.preventDefault();
              if (editing)
                save.mutate({
                  saleId: editing.lines[0].id,
                  expected: editing.shipment?.updatedAt ?? null,
                  fields,
                });
            }}
          >
            <label className="grid gap-1.5 text-sm font-medium">
              Trạng thái
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-3"
                value={fields.status}
                onChange={event =>
                  setFields({ ...fields, status: event.target.value as Status })
                }
              >
                {statuses.map(status => (
                  <option key={status} value={status}>
                    {shipmentLabels[status]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Hạn gửi
              <Input
                type="date"
                value={fields.sendBy ?? ""}
                onChange={event =>
                  setFields({ ...fields, sendBy: event.target.value || null })
                }
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Đơn vị vận chuyển
              <Input
                maxLength={100}
                value={fields.carrier}
                onChange={event =>
                  setFields({ ...fields, carrier: event.target.value })
                }
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Mã vận đơn
              <Input
                maxLength={120}
                value={fields.trackingNumber}
                onChange={event =>
                  setFields({ ...fields, trackingNumber: event.target.value })
                }
              />
            </label>
            <Button
              className="mt-1 h-10 sm:justify-self-end"
              type="submit"
              disabled={save.isPending}
            >
              {save.isPending ? "Đang lưu…" : "Lưu giao hàng"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
