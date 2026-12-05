import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Bell, CalendarDays, CheckCircle2, ChevronLeft, DollarSign, FilterX, Package, Radio, RotateCcw, Search, ShoppingCart, Ticket, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import "../styles/lucian-thung-rac.css";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { matchesTrashQuickPeriod, type TrashQuickPeriod } from "@shared/trashQuickPeriod";
import { readTrashFilterPreferences, saveTrashFilterPreferences, type TrashFilterType } from "@shared/trashFilterPreferences";
import { isDestructiveConfirmationValid, PERMANENT_DELETE_CONFIRMATION } from "@shared/destructiveConfirmation";

const TYPES = {
  product: { label: "Sản phẩm", icon: Package, className: "border-sky-300 bg-sky-50 text-sky-900" },
  purchase: { label: "Mua hàng", icon: ShoppingCart, className: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  sale: { label: "Bán hàng", icon: DollarSign, className: "border-amber-300 bg-amber-50 text-amber-900" },
  chyusen: { label: "抽選", icon: Ticket, className: "border-red-300 bg-red-50 text-red-900" },
  source: { label: "Nguồn theo dõi", icon: Radio, className: "border-violet-300 bg-violet-50 text-violet-900" },
  notification: { label: "Thông báo", icon: Bell, className: "border-slate-300 bg-slate-50 text-slate-900" },
} as const;

type TrashType = Exclude<TrashFilterType, "all">;

/* Lucian #470 icon tile per trash type (initials + tile color). */
const TILE: Record<TrashType, { short: string; color: string }> = {
  product: { short: "SP", color: "#E5484D" },
  purchase: { short: "MUA", color: "#3D6BFF" },
  sale: { short: "BÁN", color: "#7B61FF" },
  chyusen: { short: "CY", color: "#1F9D62" },
  source: { short: "NG", color: "#9333EA" },
  notification: { short: "TB", color: "#64748B" },
};

const CHECK_SVG = (<svg viewBox="0 0 24 24"><path d="m5.5 12.5 4 4 9-9.5" /></svg>);

/* Lucian #436 trash icon (lid + body groups; the drop-in document stays
   invisible until the element's own animation runs). */
const TRASH_ICON_SVG = (<svg viewBox="0 0 32 32"><g className="lid"><path d="M5.5 9.5h21" /><path d="M12.5 9V7a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 19.5 7v2" /></g><g className="bd"><path d="M8 10.5l1.3 14.6a2.4 2.4 0 0 0 2.4 2.2h8.6a2.4 2.4 0 0 0 2.4-2.2L24 10.5" /><path d="M13.5 15v7.5M18.5 15v7.5" /></g></svg>);

function formatDeletedAt(value: Date | string) {
  return new Date(value).toLocaleString("vi-VN", { dateStyle: "medium", timeStyle: "short" });
}

function deletedDateKey(value: Date | string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function PermanentDeleteDialog({ title, description, label, disabled, size = "default", onConfirm }: { title: string; description: string; label: string; disabled?: boolean; size?: "default" | "sm"; onConfirm: () => void }) {
  const [confirmation, setConfirmation] = useState("");
  return <AlertDialog onOpenChange={(open) => { if (!open) setConfirmation(""); }}><AlertDialogTrigger asChild><Button size={size} variant="destructive" disabled={disabled}><Trash2 className={size === "sm" ? "mr-1.5 h-3.5 w-3.5" : "mr-2 h-4 w-4"} /><span className="rgb-action-label">{label}</span></Button></AlertDialogTrigger><AlertDialogContent className="lx-trash ux"><div className="u436-ic" aria-hidden="true">{TRASH_ICON_SVG}</div><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader><div className="space-y-2"><p className="text-xs font-semibold text-red-600">Nhập <span className="font-mono">{PERMANENT_DELETE_CONFIRMATION}</span> để xác nhận.</p><Input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder={PERMANENT_DELETE_CONFIRMATION} aria-label="Xác nhận xóa vĩnh viễn" /></div><AlertDialogFooter><AlertDialogCancel>Hủy</AlertDialogCancel><AlertDialogAction className="bg-red-600 hover:bg-red-700" disabled={!isDestructiveConfirmationValid(confirmation, PERMANENT_DELETE_CONFIRMATION)} onClick={onConfirm}><span className="rgb-action-label">Xóa vĩnh viễn</span></AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>;
}

export default function Trash() {
  const [filter, setFilter] = useState<TrashFilterType>(() => readTrashFilterPreferences().filter);
  const [search, setSearch] = useState(() => readTrashFilterPreferences().search);
  const [deletedDate, setDeletedDate] = useState(() => readTrashFilterPreferences().deletedDate);
  const [quickPeriod, setQuickPeriod] = useState<TrashQuickPeriod>(() => readTrashFilterPreferences().quickPeriod);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const { data: items = [], isLoading } = trpc.trash.list.useQuery();
  const utils = trpc.useUtils();
  const invalidateRestoredData = () => {
    utils.trash.list.invalidate();
    utils.products.list.invalidate();
    utils.purchases.list.invalidate();
    utils.sales.list.invalidate();
    utils.chyusen.list.invalidate();
    utils.chyusen.sources.invalidate();
    utils.chyusen.notifications.invalidate();
    utils.dashboard.stats.invalidate();
  };
  const restore = trpc.trash.restore.useMutation({
    onSuccess: (data) => { toast.success(`Đã khôi phục ${data.title}.`); invalidateRestoredData(); },
    onError: (error) => toast.error(error.message),
  });
  const restoreMany = trpc.trash.restoreMany.useMutation({
    onSuccess: ({ restoredCount }) => { toast.success(`Đã khôi phục ${restoredCount} mục đã chọn.`); setSelectedIds([]); invalidateRestoredData(); },
    onError: (error) => toast.error(error.message),
  });
  const emptyTrash = trpc.trash.empty.useMutation({
    onSuccess: ({ purgedCount }) => { toast.success(purgedCount ? `Đã xóa vĩnh viễn ${purgedCount} mục trong Thùng rác.` : "Thùng rác đã trống."); setSelectedIds([]); utils.trash.list.invalidate(); },
    onError: (error) => toast.error(error.message),
  });
  const purgeMany = trpc.trash.purgeMany.useMutation({
    onSuccess: ({ purgedCount }) => { toast.success(`Đã xóa vĩnh viễn ${purgedCount} mục đã chọn.`); setSelectedIds([]); utils.trash.list.invalidate(); },
    onError: (error) => toast.error(error.message),
  });

  const hasFilters = filter !== "all" || Boolean(search.trim()) || Boolean(deletedDate) || quickPeriod !== "all";
  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("vi-VN");
    return items.filter((item) => {
      const config = TYPES[item.entityType as TrashType] || TYPES.product;
      return (filter === "all" || item.entityType === filter)
        && (!keyword || item.title.toLocaleLowerCase("vi-VN").includes(keyword) || config.label.toLocaleLowerCase("vi-VN").includes(keyword))
        && (!deletedDate || deletedDateKey(item.deletedAt) === deletedDate)
        && matchesTrashQuickPeriod(item.deletedAt, quickPeriod);
    });
  }, [deletedDate, filter, items, quickPeriod, search]);
  const visibleIds = useMemo(() => filteredItems.map((item) => item.id), [filteredItems]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id));
  const typeCounts = useMemo(() => items.reduce<Record<TrashType, number>>((counts, item) => {
    const entityType = item.entityType as TrashType;
    if (entityType in TYPES) counts[entityType] += 1;
    return counts;
  }, { product: 0, purchase: 0, sale: 0, chyusen: 0, source: 0, notification: 0 }), [items]);
  const quickPeriodCounts = useMemo(() => ({
    week: items.filter((item) => matchesTrashQuickPeriod(item.deletedAt, "week")).length,
    month: items.filter((item) => matchesTrashQuickPeriod(item.deletedAt, "month")).length,
  }), [items]);

  useEffect(() => setSelectedIds((current) => {
    const next = current.filter((id) => items.some((item) => item.id === id));
    return next.length === current.length ? current : next;
  }), [items]);

  useEffect(() => {
    saveTrashFilterPreferences({ filter, search, deletedDate, quickPeriod });
  }, [deletedDate, filter, quickPeriod, search]);

  const clearFilters = () => { setFilter("all"); setSearch(""); setDeletedDate(""); setQuickPeriod("all"); };
  const toggleSelected = (id: number, checked: boolean) => setSelectedIds((current) => checked ? Array.from(new Set([...current, id])) : current.filter((selectedId) => selectedId !== id));
  const toggleAllVisible = (checked: boolean) => setSelectedIds((current) => checked ? Array.from(new Set([...current, ...visibleIds])) : current.filter((id) => !visibleIds.includes(id)));

  return (
    <main className="lx-trash ux min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"><div><div className="mb-2 flex items-center gap-2 text-red-600"><Trash2 className="h-5 w-5" /><span className="text-sm font-bold uppercase tracking-[0.16em]">Khôi phục dữ liệu</span></div><h1 className="page-title-rgb text-3xl font-black tracking-tight">Thùng rác</h1><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Các mục bạn xóa từ sản phẩm, giao dịch, 抽選, nguồn theo dõi và thông báo sẽ nằm ở đây để có thể khôi phục.</p></div><PermanentDeleteDialog label="Làm sạch thùng rác" title="Xóa vĩnh viễn toàn bộ Thùng rác?" description="Thao tác này xóa vĩnh viễn tất cả mục đang nằm trong Thùng rác và không thể hoàn tác." disabled={!items.length || emptyTrash.isPending} onConfirm={() => emptyTrash.mutate({ confirmed: true })} /></header>

        <Card className="border-red-200 bg-red-50/60 dark:border-red-900/60 dark:bg-red-950/20"><CardContent className="flex gap-3 p-4 text-sm text-red-900 dark:text-red-100"><ChevronLeft className="mt-0.5 h-4 w-4 shrink-0" /><p>Khôi phục sẽ đưa dữ liệu về trạng thái ngay trước khi xóa. Dữ liệu phụ thuộc như giao dịch mua/bán của sản phẩm cũng được khôi phục cùng bản ghi liên quan.</p></CardContent></Card>

        <section className="space-y-3 rounded-2xl border border-border bg-card/70 p-3 shadow-sm"><div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm tên mục hoặc loại dữ liệu..." className="pl-9" aria-label="Tìm trong Thùng rác" /></div><div className="flex min-w-0 gap-2 sm:items-center"><div className="min-w-0 flex-1 sm:w-48 sm:flex-none"><Select value={filter} onValueChange={(value) => setFilter(value as TrashFilterType)}><SelectTrigger className="h-9 w-full px-2 text-xs sm:h-10 sm:px-3 sm:text-sm"><SelectValue placeholder="Lọc loại dữ liệu" /></SelectTrigger><SelectContent><SelectItem value="all">Tất cả dữ liệu</SelectItem>{Object.entries(TYPES).map(([key, config]) => <SelectItem key={key} value={key}>{config.label}</SelectItem>)}</SelectContent></Select></div><div className="relative min-w-0 flex-1 sm:w-44 sm:flex-none">{!deletedDate && <span className="pointer-events-none absolute left-2 top-1/2 z-10 flex -translate-y-1/2 items-center gap-1 text-[11px] text-muted-foreground sm:left-3 sm:text-sm"><CalendarDays className="h-3.5 w-3.5" />Ngày xóa</span>}<Input type="date" value={deletedDate} onChange={(event) => { setDeletedDate(event.target.value); setQuickPeriod("all"); }} className={`h-9 min-w-0 w-full px-1.5 text-[11px] sm:h-10 sm:px-3 sm:text-sm ${deletedDate ? "" : "text-transparent"}`} aria-label="Lọc theo ngày xóa" /></div></div></div><div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3"><span className="mr-1 text-xs text-muted-foreground">Lọc nhanh:</span>{([{ value: "week", label: "Tuần này", count: quickPeriodCounts.week }, { value: "month", label: "Tháng này", count: quickPeriodCounts.month }] as const).map((option) => <Button key={option.value} type="button" size="sm" variant={quickPeriod === option.value ? "default" : "outline"} className={quickPeriod === option.value ? "h-7 bg-red-600 px-2 text-xs text-white hover:bg-red-700" : "h-7 px-2 text-xs"} onClick={() => { setQuickPeriod(option.value); setDeletedDate(""); }}>{option.label} <span className="ml-1 opacity-80">{option.count}</span></Button>)}</div><div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3"><span className="mr-1 text-xs text-muted-foreground">Loại dữ liệu:</span>{(Object.entries(TYPES) as [TrashType, typeof TYPES[TrashType]][]).map(([key, config]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(filter === key ? "all" : key)} className={`lx-chip${filter === key ? " on" : ""}`}>{config.label} <i>{typeCounts[key]}</i></button>)}</div>{hasFilters && <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs"><span className="text-muted-foreground">Đang lọc {filteredItems.length} mục theo điều kiện đã chọn.</span><Button size="sm" variant="ghost" onClick={clearFilters}><FilterX className="mr-1.5 h-3.5 w-3.5" />Xóa bộ lọc</Button></div>}</section>

        {selectedIds.length > 0 && <section className="sticky top-3 z-10 flex flex-col gap-3 rounded-xl border border-red-500/30 bg-card/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between"><p className="text-sm font-semibold">Đã chọn {selectedIds.length} mục</p><div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => restoreMany.mutate({ ids: selectedIds })} disabled={restoreMany.isPending || purgeMany.isPending}><RotateCcw className="mr-1.5 h-3.5 w-3.5" />Khôi phục đã chọn</Button><PermanentDeleteDialog size="sm" label="Xóa vĩnh viễn" title={`Xóa vĩnh viễn ${selectedIds.length} mục đã chọn?`} description="Các mục đã chọn sẽ không thể khôi phục sau thao tác này." disabled={restoreMany.isPending || purgeMany.isPending} onConfirm={() => purgeMany.mutate({ ids: selectedIds, confirmed: true })} /><Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>Bỏ chọn</Button></div></section>}

        <section className="space-y-3"><div className="flex items-center justify-between"><label className="u433-row"><input className="u433-in" type="checkbox" checked={allVisibleSelected} disabled={!visibleIds.length} onChange={(event) => toggleAllVisible(event.target.checked)} aria-label="Chọn tất cả mục đang hiển thị" /><span className="u433-cb" aria-hidden="true">{CHECK_SVG}</span><span className="text-sm font-bold">Mục đã xóa</span></label><span className="text-sm text-muted-foreground">{filteredItems.length} mục</span></div>{isLoading ? <div className="grid gap-3">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-muted" />)}</div> : filteredItems.length === 0 ? <Card><CardContent className="flex flex-col items-center gap-3 py-14 text-center"><CheckCircle2 className="h-10 w-10 text-emerald-500" /><div><p className="font-bold">{items.length ? "Không tìm thấy mục phù hợp" : "Thùng rác đang trống"}</p><p className="mt-1 text-sm text-muted-foreground">{items.length ? "Thử thay đổi từ khóa hoặc ngày xóa." : "Các mục đã xóa sẽ xuất hiện tại đây để bạn khôi phục khi cần."}</p></div></CardContent></Card> : <div className="ux u470"><div className="u470-cd"><ul className="u470-ls">{filteredItems.map((item) => { const config = TYPES[item.entityType as TrashType] || TYPES.product; const tile = TILE[item.entityType as TrashType] || TILE.product; const selected = selectedSet.has(item.id); return <li key={item.id} className={`u470-r${selected ? " is-selected" : ""}`}><div><div className="u470-in"><label className="u433-row" style={{ gap: 0 }}><input className="u433-in" type="checkbox" checked={selected} onChange={(event) => toggleSelected(item.id, event.target.checked)} aria-label={`Chọn ${item.title}`} /><span className="u433-cb" aria-hidden="true">{CHECK_SVG}</span></label><i className="u470-ic" style={{ "--u470-c": tile.color } as CSSProperties} aria-hidden="true">{tile.short}</i><span className="u470-tx"><b>{item.title}</b><small>{config.label} · Đã xóa {formatDeletedAt(item.deletedAt)}</small></span><button type="button" className="u470-res" onClick={() => restore.mutate({ id: item.id })} disabled={restore.isPending || restoreMany.isPending}>Khôi phục</button></div></div></li>; })}</ul></div></div>}</section>
      </div>
    </main>
  );
}
