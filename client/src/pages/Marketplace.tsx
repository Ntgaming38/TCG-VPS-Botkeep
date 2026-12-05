import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { marketplaceAutoSyncStatusLabel } from "@shared/marketplaceAutoSync";
import { formatSignedYen, formatYen } from "@shared/formatYen";
import { marketplaceFilterLabel, marketplaceMetricFilter, MARKETPLACE_FILTER_STORAGE_KEY, MARKETPLACE_SEARCH_STORAGE_KEY, parseMarketplaceFilter, parseMarketplaceSearch, shouldClearMarketplaceFiltersOnKey, type MarketplaceFilter } from "@shared/marketplaceMetricFilter";
import { getMarketplacePriceChange, getMarketplacePriceTrend, marketplacePriceSourceLabel, parseMarketplaceHistoryPeriod, type MarketplaceHistoryPeriod, type MarketplacePriceHistoryPoint, type MarketplacePriceMovement24h } from "@shared/marketplacePriceHistory";
import { RankBadge } from "@/components/RankBadge";
import { ProductImageAdjuster } from "@/components/ProductImageAdjuster";
import { SyncErrorHistory, formatDuration } from "@/components/SyncErrorHistory";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Link2,
  Loader2,
  Package,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import "../styles/lucian-marketplace.css";

type PriceUpdatePayload = { id: number; marketPrice: number };
type BulkResult = { updatedCount: number; skippedCount: number; errors: Array<{ productName: string; message: string }> };
type SyncErrorHistoryEntry = { id: number; productId: number; productName: string; sourceUrl: string; cardRank: string | null; errorMessage: string; occurredAt: Date; resolvedAt: Date | null };

export default function Marketplace() {
  const [search, setSearch] = useState(() => typeof window === "undefined" ? "" : parseMarketplaceSearch(window.localStorage.getItem(MARKETPLACE_SEARCH_STORAGE_KEY)));
  const [filter, setFilter] = useState<MarketplaceFilter>(() => typeof window === "undefined" ? "all" : parseMarketplaceFilter(window.localStorage.getItem(MARKETPLACE_FILTER_STORAGE_KEY)));
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(0);
  const [bulkResult, setBulkResult] = useState<BulkResult | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkElapsedSeconds, setBulkElapsedSeconds] = useState(0);
  const [syncErrors, setSyncErrors] = useState<Record<number, string>>({});
  const [historyProduct, setHistoryProduct] = useState<any | null>(null);
  const [historyPeriod, setHistoryPeriod] = useState<MarketplaceHistoryPeriod>(30);
  const utils = trpc.useUtils();
  const { data: products } = trpc.products.list.useQuery({ status: "in_stock", search: search || undefined });
  const { data: autoSyncStatus } = trpc.products.autoSyncStatus.useQuery();
  const { data: syncErrorHistory } = trpc.products.syncErrorHistory.useQuery();
  const historyProductId = historyProduct?.id ?? 0;
  const historyQueryInput = useMemo(() => ({ productId: historyProductId, days: historyPeriod }), [historyProductId, historyPeriod]);
  const priceHistoryQuery = trpc.products.priceHistory.useQuery(historyQueryInput, { enabled: historyProductId > 0 });
  const { data: priceChanges24h } = trpc.products.priceChanges24h.useQuery();
  const priceChanges24hByProductId = useMemo(() => new Map((priceChanges24h ?? []).map((change) => [change.productId, change as MarketplacePriceMovement24h])), [priceChanges24h]);
  const productList = products ?? [];
  const linkedProducts = productList.filter((product: any) => Boolean(product.snkrdunkUrl));
  const syncedProducts = linkedProducts.filter((product: any) => Boolean(product.snkrdunkLastSyncedAt));
  const pendingProducts = linkedProducts.filter((product: any) => !product.snkrdunkLastSyncedAt);
  const persistentSyncErrors = useMemo(() => Object.fromEntries((syncErrorHistory?.history ?? []).filter((entry: SyncErrorHistoryEntry) => !entry.resolvedAt).map((entry: SyncErrorHistoryEntry) => [entry.productId, entry.errorMessage])), [syncErrorHistory]);
  const activeSyncErrors = { ...persistentSyncErrors, ...syncErrors };
  const activeSyncErrorIds = useMemo(() => new Set(Object.keys(activeSyncErrors).map(Number)), [activeSyncErrors]);
  const syncErrorCount = syncErrorHistory?.activeCount ?? activeSyncErrorIds.size;
  const visibleProducts = useMemo(() => productList.filter((product: any) => {
    if (filter === "synced") return Boolean(product.snkrdunkUrl && product.snkrdunkLastSyncedAt);
    if (filter === "pending") return Boolean(product.snkrdunkUrl && !product.snkrdunkLastSyncedAt);
    if (filter === "unlinked") return !product.snkrdunkUrl;
    if (filter === "error") return activeSyncErrorIds.has(product.id);
    return true;
  }), [activeSyncErrorIds, filter, productList]);
  const refreshProducts = () => { utils.products.list.invalidate(); utils.products.syncErrorHistory.invalidate(); };

  const updatePrice = trpc.products.updateMarketPrice.useMutation({
    onSuccess: () => { toast.success("Đã cập nhật giá thị trường thủ công!"); refreshProducts(); },
    onError: (err) => toast.error(err.message),
  });
  const updateUrl = trpc.products.updateSnkrdunkUrl.useMutation({
    onSuccess: (_, variables) => { setSyncErrors((current) => { const next = { ...current }; delete next[variables.id]; return next; }); toast.success("Đã lưu link sản phẩm SNKRDUNK!"); refreshProducts(); },
    onError: (err) => toast.error(err.message),
  });
  const syncPrice = trpc.products.syncSnkrdunkPrice.useMutation({
    onSuccess: (result, variables) => { setSyncErrors((current) => { const next = { ...current }; delete next[variables.id]; return next; }); toast.success(`${result.productName}: giá SNKRDUNK ${formatYen(result.marketPrice)}`); refreshProducts(); },
    onError: (err, variables) => { setSyncErrors((current) => ({ ...current, [variables.id]: err.message })); utils.products.syncErrorHistory.invalidate(); toast.error(err.message); },
  });
  const retrySyncError = trpc.products.retrySyncError.useMutation({
    onSuccess: (result) => { setSyncErrors((current) => { const next = { ...current }; delete next[result.productId]; return next; }); toast.success(`Đã thử lại ${result.productName}: ${formatYen(result.marketPrice)}`); refreshProducts(); },
    onError: (err) => { utils.products.syncErrorHistory.invalidate(); toast.error(`Thử lại không thành công: ${err.message}`); },
  });
  const syncAll = trpc.products.syncAllSnkrdunk.useMutation({
    onSuccess: (result) => {
      setBulkProgress(100); setBulkResult(result); setBulkError(null); setSyncErrors(() => { const next: Record<number, string> = {}; result.errors.forEach((error) => { const matchingProduct = productList.find((product: any) => product.name === error.productName); if (matchingProduct) next[matchingProduct.id] = error.message; }); return next; }); refreshProducts();
      if (result.updatedCount > 0) toast.success(`Đã đồng bộ ${result.updatedCount} sản phẩm SNKRDUNK. Bỏ qua ${result.skippedCount} sản phẩm.`);
      else if (result.errors.length === 0) toast.info(`Chưa có sản phẩm nào được gắn link SNKRDUNK. Đã bỏ qua ${result.skippedCount} sản phẩm.`);
      result.errors.forEach((error) => toast.error(`${error.productName}: ${error.message}`));
    },
    onError: (err) => { setBulkProgress(100); setBulkError(err.message); toast.error(err.message); },
  });

  useEffect(() => {
    if (!syncAll.isPending) return;
    setBulkProgress(8);
    const startedAt = Date.now();
    setBulkElapsedSeconds(0);
    const timer = window.setInterval(() => { setBulkProgress((current) => Math.min(current + 6, 96)); setBulkElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000)); }, 650);
    return () => window.clearInterval(timer);
  }, [syncAll.isPending]);

  useEffect(() => {
    window.localStorage.setItem(MARKETPLACE_FILTER_STORAGE_KEY, filter);
  }, [filter]);

  useEffect(() => {
    window.localStorage.setItem(MARKETPLACE_SEARCH_STORAGE_KEY, search);
  }, [search]);

  const startBulkSync = () => {
    setBulkProgress(0); setBulkResult(null); setBulkError(null); setBulkElapsedSeconds(0); setBulkOpen(true); syncAll.mutate();
  };
  const clearFilters = () => { setSearch(""); setFilter("all"); };
  const hasActiveFilters = filter !== "all" || Boolean(search.trim());

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (!shouldClearMarketplaceFiltersOnKey(event.key, hasActiveFilters)) return;
      event.preventDefault();
      clearFilters();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [hasActiveFilters]);

  return (
    <div className="lx-marketplace space-y-6 pb-8">
      <section className="lx-sync-card flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-red-600"><BarChart3 className="h-4 w-4" />Market intelligence</div>
          <h1 className="page-title-rgb text-2xl font-bold text-foreground md:text-3xl">Marketplace</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Theo dõi chênh lệch giá, trạng thái link và đồng bộ giá theo Rank Card đã chọn từ SNKRDUNK.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className={`lx-sync-dot ${autoSyncStatus?.isEnabled ? "" : "warn"}`} aria-hidden="true" />
            <span className={autoSyncStatus?.isEnabled ? "font-medium text-emerald-700" : "font-medium text-amber-700"}>{autoSyncStatus?.isEnabled ? `Tự động mỗi 6 giờ · tối đa ${autoSyncStatus.batchSize} sản phẩm/lần` : "Đang chuẩn bị đồng bộ tự động mỗi 6 giờ"}</span>
            {autoSyncStatus?.lastRunStatus && <span className={`rounded-full px-2 py-0.5 font-semibold ${autoSyncStatus.lastRunStatus === "success" ? "bg-emerald-100 text-emerald-800" : autoSyncStatus.lastRunStatus === "partial" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>{marketplaceAutoSyncStatusLabel(autoSyncStatus.lastRunStatus)}</span>}
            {autoSyncStatus?.lastRunAt && <span className="text-muted-foreground">Lần gần nhất: {new Date(autoSyncStatus.lastRunAt).toLocaleString("vi-VN")}</span>}
          </div>
          {autoSyncStatus?.lastRunSummary && <p className="mt-1 text-xs text-muted-foreground">{autoSyncStatus.lastRunSummary}</p>}
        </div>
        <Button className="bg-primary text-primary-foreground shadow-md shadow-red-500/20 hover:bg-primary/90" onClick={startBulkSync} disabled={syncAll.isPending || linkedProducts.length === 0}>
          {syncAll.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} <span className="rgb-action-label">Đồng bộ tất cả giá</span>
        </Button>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricCard icon={<Package className="h-5 w-5" />} label="Tổng sản phẩm" value={productList.length} tone="neutral" active={filter === marketplaceMetricFilter.total} onClick={() => setFilter(marketplaceMetricFilter.total)} />
        <MetricCard icon={<CheckCircle2 className="h-5 w-5" />} label="Đã đồng bộ" value={syncedProducts.length} tone="success" active={filter === marketplaceMetricFilter.synced} onClick={() => setFilter(marketplaceMetricFilter.synced)} />
        <MetricCard icon={<Clock3 className="h-5 w-5" />} label="Chờ đồng bộ" value={pendingProducts.length} tone="warning" active={filter === marketplaceMetricFilter.pending} onClick={() => setFilter(marketplaceMetricFilter.pending)} />
        <MetricCard icon={<Link2 className="h-5 w-5" />} label="Chưa gắn link" value={productList.length - linkedProducts.length} tone="danger" active={filter === marketplaceMetricFilter.unlinked} onClick={() => setFilter(marketplaceMetricFilter.unlinked)} />
        <MetricCard icon={<TriangleAlert className="h-5 w-5" />} label="Lỗi đồng bộ" value={syncErrorCount} tone="danger" active={filter === marketplaceMetricFilter.error} onClick={() => setFilter(marketplaceMetricFilter.error)} />
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card/70 p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 lg:max-w-xl"><div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs"><span className="inline-flex items-center gap-1 rounded-full border border-red-500/25 bg-red-500/10 px-2 py-1 font-medium text-red-300"><SlidersHorizontal className="h-3 w-3" />Đang xem: {marketplaceFilterLabel(filter)}</span>{search.trim() && <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-1 font-medium text-sky-200"><Search className="h-3 w-3 shrink-0" /><span className="truncate">Từ khóa: “{search.trim()}”</span></span>}{hasActiveFilters && <span className="text-muted-foreground">Nhấn <kbd className="rounded border border-border bg-background px-1 py-0.5 font-mono text-[10px] text-foreground">Esc</kbd> để xóa</span>}</div><div className="flex min-w-0 gap-2"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input placeholder="Tìm sản phẩm, series..." value={search} onChange={(event) => setSearch(event.target.value)} className="h-10 border-border bg-background pl-10" aria-label="Tìm sản phẩm Marketplace" /></div><Button type="button" variant="outline" size="sm" onClick={clearFilters} disabled={!hasActiveFilters} className="h-10 shrink-0 border-border bg-background text-xs"><XCircle className="mr-1.5 h-3.5 w-3.5" />Xóa bộ lọc</Button></div></div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0"><SlidersHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" /><FilterButton active={filter === "all"} onClick={() => setFilter("all")}>Tất cả ({productList.length})</FilterButton><FilterButton active={filter === "synced"} onClick={() => setFilter("synced")}>Đã đồng bộ ({syncedProducts.length})</FilterButton><FilterButton active={filter === "pending"} onClick={() => setFilter("pending")}>Chờ đồng bộ ({pendingProducts.length})</FilterButton><FilterButton active={filter === "unlinked"} onClick={() => setFilter("unlinked")}>Chưa gắn link ({productList.length - linkedProducts.length})</FilterButton><FilterButton active={filter === "error"} onClick={() => setFilter("error")}>Lỗi đồng bộ ({syncErrorCount})</FilterButton></div>
      </section>

      <SyncErrorHistory history={(syncErrorHistory?.history ?? []) as SyncErrorHistoryEntry[]} onRetry={(id) => retrySyncError.mutate({ id })} retryingId={retrySyncError.isPending ? retrySyncError.variables?.id : undefined} />

      {visibleProducts.length === 0 ? <EmptyMarketplace /> : <MarketplaceTable products={visibleProducts} syncErrors={activeSyncErrors} priceChanges24hByProductId={priceChanges24hByProductId} onSaveUrl={(id: number, url: string) => updateUrl.mutate({ id, snkrdunkUrl: url })} onSync={(id: number) => syncPrice.mutate({ id })} onUpdatePrice={(payload: PriceUpdatePayload) => updatePrice.mutate(payload)} onOpenHistory={setHistoryProduct} isSavingUrl={updateUrl.isPending} isSyncing={syncPrice.isPending} isUpdatingPrice={updatePrice.isPending} />}

      <PriceHistoryDialog product={historyProduct} history={(priceHistoryQuery.data ?? []) as MarketplacePriceHistoryPoint[]} period={historyPeriod} loading={priceHistoryQuery.isLoading} error={priceHistoryQuery.error?.message} onPeriodChange={(days) => setHistoryPeriod(parseMarketplaceHistoryPeriod(days))} onOpenChange={(open) => !open && setHistoryProduct(null)} />

      <Dialog open={bulkOpen} onOpenChange={(open) => !syncAll.isPending && setBulkOpen(open)}>
        <DialogContent className="border-border bg-card sm:max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-foreground">{syncAll.isPending ? <Loader2 className="h-5 w-5 animate-spin text-red-600" /> : bulkError ? <XCircle className="h-5 w-5 text-red-600" /> : <CheckCircle2 className="h-5 w-5 text-green-600" />} Đồng bộ giá SNKRDUNK hàng loạt</DialogTitle><DialogDescription>{syncAll.isPending ? `Đang xử lý ${linkedProducts.length} sản phẩm đã gắn link. Ước tính còn khoảng ${formatDuration(Math.max(0, Math.ceil(linkedProducts.length / 3) * 8 - bulkElapsedSeconds))}.` : bulkError ? "Yêu cầu đồng bộ chưa hoàn tất. Dữ liệu giá cũ vẫn được giữ nguyên." : "Đã nhận kết quả đồng bộ. Các sản phẩm không có giá hợp lệ không bị ghi đè."}</DialogDescription></DialogHeader>
          <div className="space-y-4 py-2"><div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Tiến trình yêu cầu</span><span className="font-semibold text-foreground">{bulkProgress}%</span></div><Progress value={bulkProgress} className="h-3" />{syncAll.isPending && <p className="text-xs text-muted-foreground">Đang kiểm tra giá đúng Rank Card theo từng URL. URL lỗi hoặc chậm sẽ được ghi nhận riêng, không chặn các sản phẩm còn lại.</p>}{bulkError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{bulkError}</p>}{bulkResult && <div className="grid grid-cols-3 gap-2 text-center"><ResultStat label="Đã cập nhật" value={bulkResult.updatedCount} tone="success" /><ResultStat label="Bỏ qua" value={bulkResult.skippedCount} tone="warning" /><ResultStat label="Lỗi" value={bulkResult.errors.length} tone="danger" /></div>}{bulkResult?.errors.length ? <div className="max-h-36 space-y-2 overflow-y-auto rounded-lg border border-red-100 bg-red-50 p-3 text-xs text-red-700">{bulkResult.errors.map((error, index) => <p key={`${error.productName}-${index}`}><strong>{error.productName}:</strong> {error.message}</p>)}</div> : null}</div>
          {!syncAll.isPending && <Button className="w-full bg-primary text-primary-foreground" onClick={() => setBulkOpen(false)}>Đóng</Button>}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MetricCard({ icon, label, value, tone, active, onClick }: { icon: React.ReactNode; label: string; value: number; tone: "neutral" | "success" | "warning" | "danger"; active: boolean; onClick: () => void }) {
  const toneClasses = {
    neutral: { card: "border-violet-500/40 bg-violet-950/40 text-violet-100 shadow-[0_10px_24px_rgba(76,29,149,0.18)]", icon: "bg-violet-500/15 text-violet-300" },
    success: { card: "border-green-500/50 bg-green-950/45 text-green-100 shadow-[0_10px_24px_rgba(20,83,45,0.2)]", icon: "bg-green-500/20 text-green-300" },
    warning: { card: "border-amber-500/40 bg-amber-950/35 text-amber-100 shadow-[0_10px_24px_rgba(120,53,15,0.16)]", icon: "bg-amber-500/15 text-amber-300" },
    danger: { card: "border-red-500/40 bg-red-950/35 text-red-100 shadow-[0_10px_24px_rgba(127,29,29,0.16)]", icon: "bg-red-500/15 text-red-300" },
  };
  const palette = toneClasses[tone];
  return <button type="button" onClick={onClick} aria-label={`Lọc ${label}`} aria-pressed={active} className={`w-full rounded-xl border text-left transition-[transform,box-shadow,border-color,filter] duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-0 active:scale-[0.98] ${active ? "ring-1 ring-current/60" : ""} ${palette.card}`}><span className="flex items-center gap-3 p-4"><span className={`rounded-xl p-2 ${palette.icon}`}>{icon}</span><span><span className="block text-xs font-medium text-current/75">{label}</span><span className="mt-1 block text-2xl font-bold text-current">{value}</span></span></span></button>;
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${active ? "bg-primary text-primary-foreground shadow-sm" : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground"}`}>{children}</button>;
}

function EmptyMarketplace() {
  return <div className="rounded-2xl border border-dashed border-border bg-card/60 py-16 text-center"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-500"><BarChart3 className="h-8 w-8" /></div><h3 className="mt-4 text-lg font-medium text-muted-foreground">Không có sản phẩm phù hợp</h3><p className="mt-1 text-sm text-muted-foreground/70">Thử đổi bộ lọc hoặc thêm sản phẩm vào kho.</p></div>;
}

function PriceHistoryDialog({ product, history, period, loading, error, onPeriodChange, onOpenChange }: { product: any | null; history: MarketplacePriceHistoryPoint[]; period: MarketplaceHistoryPeriod; loading: boolean; error?: string; onPeriodChange: (days: MarketplaceHistoryPeriod) => void; onOpenChange: (open: boolean) => void }) {
  const trend = getMarketplacePriceTrend(history);
  const change = getMarketplacePriceChange(history);
  const currentPrice = Number(product?.marketPrice) || 0;
  const trendClass = trend === "up" ? "text-emerald-400" : trend === "down" ? "text-red-400" : "text-slate-300";
  const trendLabel = trend === "up" ? "Tăng" : trend === "down" ? "Giảm" : "Không đổi";

  return <Dialog open={Boolean(product)} onOpenChange={onOpenChange}><DialogContent className="max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] overflow-y-auto border-border bg-card p-4 sm:max-w-3xl sm:p-6"><DialogHeader><DialogTitle className="flex items-center gap-2 text-base text-foreground sm:text-lg"><BarChart3 className="h-5 w-5 shrink-0 text-red-400" />Lịch sử biến động giá</DialogTitle><DialogDescription className="break-words text-xs sm:text-sm">{product ? `${product.name} · Dữ liệu được ghi nhận khi giá thị trường thay đổi.` : ""}</DialogDescription></DialogHeader>{loading ? <div className="flex h-56 items-center justify-center sm:h-72"><Loader2 className="h-7 w-7 animate-spin text-red-400" /></div> : error ? <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">Không thể tải lịch sử giá: {error}</p> : <div className="space-y-3"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3"><PriceHistoryStat label="Giá hiện tại" value={currentPrice > 0 ? formatYen(currentPrice) : "—"} /><PriceHistoryStat label="Điểm dữ liệu" value={String(history.length)} /><PriceHistoryStat label="Xu hướng" value={trendLabel} className={trendClass} /><PriceHistoryStat label="Biến động" value={history.length > 1 ? formatSignedYen(change.amount) : "—"} className={change.amount > 0 ? "text-emerald-400" : change.amount < 0 ? "text-red-400" : "text-slate-200"} /></div>{history.length === 0 ? <div className="rounded-xl border border-dashed border-border bg-background/60 py-9 text-center sm:py-12"><BarChart3 className="mx-auto h-8 w-8 text-muted-foreground" /><p className="mt-3 font-medium text-foreground">Chưa có dữ liệu biến động giá</p><p className="mt-1 text-sm text-muted-foreground">Hệ thống sẽ tự ghi nhận khi bạn đồng bộ SNKRDUNK hoặc cập nhật giá thủ công.</p></div> : <><LucianPriceChart history={history} period={period} onPeriodChange={onPeriodChange} /><div className="max-h-28 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-background/60 sm:max-h-32">{[...history].reverse().map((point) => <div key={point.id} className="flex items-center justify-between gap-2 px-2 py-2 text-xs sm:px-3"><span className="min-w-0 truncate text-muted-foreground">{new Date(point.createdAt).toLocaleString("vi-VN")} · {marketplacePriceSourceLabel(point.source)}</span><span className="shrink-0 font-semibold text-foreground">{formatYen(Number(point.newPrice))}</span></div>)}</div></>}</div>}</DialogContent></Dialog>;
}

function PriceHistoryStat({ label, value, className = "text-foreground" }: { label: string; value: string; className?: string }) {
  return <div className="rounded-lg border border-border bg-background/60 p-2 sm:p-3"><p className="text-[10px] text-muted-foreground sm:text-[11px]">{label}</p><p className={`mt-1 truncate text-sm font-bold sm:text-base ${className}`}>{value}</p></div>;
}

/* Lucian UX/UI Prompt #096 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#096
   Port of the #096 scrub chart: the element's script runs on mount against the
   real price-history points (resampled to the element's 61 positions so its
   morph/scrub geometry is unchanged). The period buttons are wired to the
   dialog's existing onPeriodChange handler; the demo's decorative event marker
   is dropped because the real history has no event labels. */
const LUCIAN_CHART_POINTS = 61;
const LUCIAN_CHART_PERIODS = [7, 30, 90] as const;

function LucianPriceChart({ history, period, onPeriodChange }: { history: MarketplacePriceHistoryPoint[]; period: MarketplaceHistoryPeriod; onPeriodChange: (days: MarketplaceHistoryPeriod) => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const ysRef = useRef<number[] | null>(null);
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { values, labels } = useMemo(() => {
    const rawValues = history.map((point) => Number(point.newPrice) || 0);
    const rawLabels = history.map((point) => new Date(point.createdAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }));
    const n = LUCIAN_CHART_POINTS;
    if (rawValues.length === 0) return { values: [] as number[], labels: [] as string[] };
    if (rawValues.length === 1) return { values: Array.from({ length: n }, () => rawValues[0]), labels: Array.from({ length: n }, () => rawLabels[0]) };
    const resampledValues: number[] = [];
    const resampledLabels: string[] = [];
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * (rawValues.length - 1);
      const a = Math.floor(t);
      const b = Math.min(rawValues.length - 1, a + 1);
      resampledValues.push(Math.round(rawValues[a] + (rawValues[b] - rawValues[a]) * (t - a)));
      resampledLabels.push(rawLabels[Math.round(t)]);
    }
    return { values: resampledValues, labels: resampledLabels };
  }, [history]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || values.length < 2) return;
    const rootEl: HTMLDivElement = root;
    const q = <T extends Element>(selector: string) => root.querySelector(selector) as T;
    const price = q<HTMLElement>(".u096-p");
    const dB = q<HTMLElement>(".u096-d b");
    const dS = q<HTMLElement>(".u096-d span");
    const ch = q<HTMLElement>(".u096-ch");
    const tag = q<HTMLElement>(".u096-tag");
    const base = q<SVGPathElement>(".u096-base");
    const line = q<SVGPathElement>(".u096-line");
    const area = q<SVGPathElement>(".u096-area");
    const ref = q<SVGLineElement>(".u096-ref");
    const cur = q<SVGLineElement>(".u096-cur");
    const dot = q<SVGCircleElement>(".u096-dot");
    const ring = q<SVGCircleElement>(".u096-ring");
    const rect = q<SVGRectElement>(".u096-cp rect");
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const N = values.length, W = 340, H = 236, PT = 34, PB = 14;
    const nowLabel = `${period} ngày qua`;
    let ys: number[] | null = ysRef.current && ysRef.current.length === N ? ysRef.current.slice() : null;
    let at = N - 1, scrub = false, tw = 0, back = 0;
    function proj(v: number[]) { const mn = Math.min(...v), mx = Math.max(...v), pad = (mx - mn) * 0.12; return v.map((x) => PT + (1 - (x - mn + pad) / (mx - mn + pad * 2)) * (H - PT - PB)); }
    function X(i: number) { return (i / (N - 1)) * (W - 20); }
    function d(y: number[]) { return y.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + v.toFixed(1)).join(""); }
    function value(i: number) { const a = Math.floor(i), b = Math.min(N - 1, a + 1); return values[a] + (values[b] - values[a]) * (i - a); }
    function yAt(i: number) { const a = Math.floor(i), b = Math.min(N - 1, a + 1); return ys![a] + (ys![b] - ys![a]) * (i - a); }
    function paint() {
      const p = d(ys!);
      base.setAttribute("d", p); line.setAttribute("d", p);
      area.setAttribute("d", p + "L" + X(N - 1) + " " + H + "L0 " + H + "Z");
      ref.setAttribute("y1", String(ys![0])); ref.setAttribute("y2", String(ys![0]));
      ysRef.current = ys ? ys.slice() : null;
      place();
    }
    function place() {
      const x = X(at), y = yAt(at), v = Math.round(value(at)), d0 = v - values[0];
      rect.setAttribute("width", x.toFixed(1));
      cur.setAttribute("x1", String(x)); cur.setAttribute("x2", String(x));
      dot.setAttribute("cx", String(x)); dot.setAttribute("cy", String(y)); ring.setAttribute("cx", String(x)); ring.setAttribute("cy", String(y));
      root!.classList.toggle("dn", d0 < 0);
      price.textContent = formatYen(v);
      const pct = values[0] > 0 ? Math.abs((d0 / values[0]) * 100) : 0;
      dB.textContent = `${formatSignedYen(d0)} (${d0 >= 0 ? "+" : "−"}${pct.toFixed(2)}%)`;
      dS.textContent = scrub ? labels[Math.round(at)] : nowLabel;
      tag.textContent = labels[Math.round(at)];
      const cw = ch.clientWidth, tw2 = tag.offsetWidth, px = (x / W) * cw;
      tag.style.setProperty("--tx", Math.max(8, Math.min(cw - tw2 - 8, px - tw2 / 2)).toFixed(1) + "px");
      ch.setAttribute("aria-valuemax", String(N - 1)); ch.setAttribute("aria-valuenow", String(Math.round(at)));
      ch.setAttribute("aria-valuetext", `${scrub ? labels[Math.round(at)] : nowLabel} ${formatYen(v)}`);
    }
    function morph(to: number[]) {
      cancelAnimationFrame(tw);
      const from = ys ? ys.slice() : to.map(() => H - PB), t0 = performance.now(), dur = rm ? 1 : 650;
      const frame = (now: number) => {
        if (!rootEl.isConnected) return;
        const t = Math.min(1, (now - t0) / dur), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        ys = from.map((y, i) => y + (to[i] - y) * e);
        paint();
        if (t < 1) tw = requestAnimationFrame(frame);
      };
      tw = requestAnimationFrame(frame);
    }
    function goBack() {
      cancelAnimationFrame(back);
      const from = at, t0 = performance.now(), dur = rm ? 1 : 450;
      const frame = (now: number) => {
        if (!rootEl.isConnected) return;
        const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
        at = from + (N - 1 - from) * e; place();
        if (t < 1) back = requestAnimationFrame(frame);
      };
      back = requestAnimationFrame(frame);
    }
    function idx(e: PointerEvent) { const r = ch.getBoundingClientRect(); return Math.max(0, Math.min(N - 1, ((e.clientX - r.left) / r.width) * (W / (W - 20)) * (N - 1))); }
    function start(e: PointerEvent) { cancelAnimationFrame(back); scrub = true; root!.classList.add("scrub"); at = idx(e); place(); }
    function end() { if (!scrub) return; scrub = false; root!.classList.remove("scrub"); goBack(); }
    let touching = false;
    const onPointerDown = (e: PointerEvent) => { if (e.pointerType === "mouse") return; touching = true; ch.setPointerCapture(e.pointerId); start(e); };
    const onPointerMove = (e: PointerEvent) => { if (e.pointerType === "mouse" || touching) start(e); };
    const onPointerUp = () => { if (touching) { touching = false; end(); } };
    const onPointerCancel = () => { touching = false; end(); };
    const onPointerLeave = (e: PointerEvent) => { if (e.pointerType === "mouse") end(); };
    const onKeyDown = (e: KeyboardEvent) => {
      let s: number | undefined = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key];
      if (e.key === "Escape") { end(); return; }
      if (e.key === "Home") s = -N; else if (e.key === "End") s = N;
      if (s === undefined) return;
      e.preventDefault(); cancelAnimationFrame(back);
      scrub = true; root!.classList.add("scrub");
      at = Math.max(0, Math.min(N - 1, Math.round(at) + s)); place();
    };
    const onBlur = () => end();
    ch.addEventListener("pointerdown", onPointerDown);
    ch.addEventListener("pointermove", onPointerMove);
    ch.addEventListener("pointerup", onPointerUp);
    ch.addEventListener("pointercancel", onPointerCancel);
    ch.addEventListener("pointerleave", onPointerLeave);
    ch.addEventListener("keydown", onKeyDown);
    ch.addEventListener("blur", onBlur);
    morph(proj(values));
    return () => {
      cancelAnimationFrame(tw); cancelAnimationFrame(back);
      ch.removeEventListener("pointerdown", onPointerDown);
      ch.removeEventListener("pointermove", onPointerMove);
      ch.removeEventListener("pointerup", onPointerUp);
      ch.removeEventListener("pointercancel", onPointerCancel);
      ch.removeEventListener("pointerleave", onPointerLeave);
      ch.removeEventListener("keydown", onKeyDown);
      ch.removeEventListener("blur", onBlur);
    };
  }, [values, labels, period]);

  const activeIndex = LUCIAN_CHART_PERIODS.indexOf(period);
  return (
    <div className="flex justify-center">
      <div ref={rootRef} className="ux u096">
        <div className="u096-h"><small><i aria-hidden="true"></i>Giá thị trường</small><b className="u096-p">{formatYen(0)}</b><div className="u096-d" aria-live="polite"><b></b><span></span></div></div>
        <div className="u096-ch" tabIndex={0} role="slider" aria-label="Lịch sử giá" aria-valuemin={0}>
          <svg viewBox="0 0 340 236" aria-hidden="true">
            <defs><linearGradient id={`${gradientId}g`} className="u096-gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopOpacity=".3" /><stop offset="1" stopOpacity="0" /></linearGradient><clipPath id={`${gradientId}c`} className="u096-cp"><rect x="0" y="-20" height="276" width="340" /></clipPath></defs>
            <line className="u096-ref" x1="0" x2="340" />
            <path className="u096-base" />
            <g clipPath={`url(#${gradientId}c)`}><path className="u096-area" fill={`url(#${gradientId}g)`} /><path className="u096-line" /></g>
            <line className="u096-cur" y1="0" y2="236" />
            <circle className="u096-ring" r="5" /><circle className="u096-dot" r="5.5" />
          </svg>
          <span className="u096-tag"></span>
        </div>
        <div className="u096-rg" role="group" aria-label="Khoảng thời gian" style={{ "--k": activeIndex } as CSSProperties}>
          {LUCIAN_CHART_PERIODS.map((days) => <button key={days} type="button" aria-pressed={period === days} onClick={() => onPeriodChange(days)}>{days} ngày</button>)}
        </div>
      </div>
    </div>
  );
}


function MarketplaceTable({ products, syncErrors, priceChanges24hByProductId, onSaveUrl, onSync, onUpdatePrice, onOpenHistory, isSavingUrl, isSyncing, isUpdatingPrice }: { products: any[]; syncErrors: Record<number, string>; priceChanges24hByProductId: Map<number, MarketplacePriceMovement24h>; onSaveUrl: (id: number, url: string) => void; onSync: (id: number) => void; onUpdatePrice: (payload: PriceUpdatePayload) => void; onOpenHistory: (product: any) => void; isSavingUrl: boolean; isSyncing: boolean; isUpdatingPrice: boolean }) {
  return <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"><div className="flex items-center justify-between border-b border-border px-4 py-3 md:px-5"><div><h2 className="font-semibold text-foreground">Danh sách theo dõi giá</h2><p className="text-xs text-muted-foreground">{products.length} sản phẩm đang hiển thị</p></div><span className="hidden text-xs text-muted-foreground sm:block">Giá tính theo ¥/SP</span></div><div className="hidden overflow-x-auto lg:block"><table className="w-full min-w-[1080px] text-left text-sm"><thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3 font-semibold">Sản phẩm</th><th className="px-4 py-3 font-semibold">Trạng thái</th><th className="px-4 py-3 text-right font-semibold">Giá mua</th><th className="px-4 py-3 text-right font-semibold">Giá thị trường</th><th className="px-4 py-3 text-right font-semibold">24 giờ</th><th className="px-4 py-3 text-right font-semibold">Chênh lệch</th><th className="px-5 py-3 text-right font-semibold">Thao tác</th></tr></thead><tbody className="divide-y divide-border">{products.map((product: any) => <MarketplaceRow key={product.id} product={product} syncError={syncErrors[product.id]} movement24h={priceChanges24hByProductId.get(product.id)} onSaveUrl={onSaveUrl} onSync={onSync} onUpdatePrice={onUpdatePrice} onOpenHistory={onOpenHistory} isSavingUrl={isSavingUrl} isSyncing={isSyncing} isUpdatingPrice={isUpdatingPrice} />)}</tbody></table></div><div className="space-y-3 p-3 lg:hidden">{products.map((product: any) => <MobileMarketplaceCard key={product.id} product={product} syncError={syncErrors[product.id]} movement24h={priceChanges24hByProductId.get(product.id)} onSaveUrl={onSaveUrl} onSync={onSync} onUpdatePrice={onUpdatePrice} onOpenHistory={onOpenHistory} isSavingUrl={isSavingUrl} isSyncing={isSyncing} isUpdatingPrice={isUpdatingPrice} />)}</div></section>;
}

function MarketplaceRow({ product, syncError, movement24h, onSaveUrl, onSync, onUpdatePrice, onOpenHistory, isSavingUrl, isSyncing, isUpdatingPrice }: { product: any; syncError?: string; movement24h?: MarketplacePriceMovement24h; onSaveUrl: (id: number, url: string) => void; onSync: (id: number) => void; onUpdatePrice: (payload: PriceUpdatePayload) => void; onOpenHistory: (product: any) => void; isSavingUrl: boolean; isSyncing: boolean; isUpdatingPrice: boolean }) {
  const [url, setUrl] = useState(product.snkrdunkUrl ?? "");
  const [editingManual, setEditingManual] = useState(false);
  const [manualPrice, setManualPrice] = useState(String(Number(product.marketPrice) || ""));
  const buyPrice = Number(product.buyPrice) || 0;
  const marketPrice = Number(product.marketPrice) || 0;
  const quantity = Number(product.quantity) || 0;
  const diff = marketPrice - buyPrice;
  const diffPercent = buyPrice > 0 ? (diff / buyPrice) * 100 : 0;
  const status = syncError ? "error" : product.snkrdunkUrl ? (product.snkrdunkLastSyncedAt ? "synced" : "pending") : "unlinked";
  const lastSynced = product.snkrdunkLastSyncedAt ? new Date(product.snkrdunkLastSyncedAt).toLocaleString("vi-VN") : null;
  const isCard = product.type === "card";
  return <tr className="align-top transition-colors hover:bg-muted/30"><td className="px-5 py-4"><div className="min-w-[230px]"><div className="flex items-start gap-3"><ProductImageAdjuster entity="product" id={product.id} kind={isCard ? "card" : "box-pack"} src={product.image} alt={product.name} initialZoom={product.imageZoom} initialPositionX={product.imagePositionX} initialPositionY={product.imagePositionY} className="h-12 w-12 shrink-0 rounded-lg" /><div><div className="flex flex-wrap items-center gap-1.5"><p className="font-semibold text-foreground">{product.name}</p>{isCard && <RankBadge rank={product.condition} marketPrice={marketPrice} className="ml-1.5" />}</div><p className="mt-1 text-xs capitalize text-muted-foreground">{product.type} · {product.series || "Không có series"} · SL {quantity}</p></div></div><div className="mt-3 flex items-center gap-2"><Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="Dán URL SNKRDUNK..." className="h-8 min-w-[200px] bg-background text-xs" aria-label={`URL SNKRDUNK cho ${product.name}`} /><Button size="sm" variant="outline" className="h-8 px-2" onClick={() => onSaveUrl(product.id, url.trim())} disabled={!url.trim() || isSavingUrl} title="Lưu URL SNKRDUNK"><Save className="h-3.5 w-3.5" /></Button>{product.snkrdunkUrl && <a href={product.snkrdunkUrl} target="_blank" rel="noreferrer" className="rounded-md p-1.5 text-red-600 hover:bg-red-50" title="Mở trang SNKRDUNK"><ExternalLink className="h-4 w-4" /></a>}</div></div></td><td className="px-4 py-4"><div className="flex min-w-[150px] flex-col items-start gap-2"><StatusBadge status={status} /><span className="text-[11px] text-muted-foreground">{lastSynced ? `Cập nhật ${lastSynced}` : product.snkrdunkUrl ? "Chưa chạy đồng bộ" : "Cần gắn URL cụ thể"}</span>{syncError && <span className="max-w-[190px] text-[11px] leading-4 text-red-600">{syncError}</span>}</div></td><td className="whitespace-nowrap px-4 py-4 text-right"><span className="font-semibold text-foreground">{formatYen(buyPrice)}</span><span className="mt-1 block text-[11px] text-muted-foreground">/SP</span></td><td className="whitespace-nowrap px-4 py-4 text-right"><span className="font-semibold text-foreground">{marketPrice > 0 ? formatYen(marketPrice) : "—"}</span><span className="mt-1 block text-[11px] text-muted-foreground">{marketPrice > 0 ? "Theo rank đã chọn" : "Chưa có giá"}</span></td><td className="whitespace-nowrap px-4 py-4 text-right"><PriceMovement24h movement={movement24h} /></td><td className="whitespace-nowrap px-4 py-4 text-right"><div className={`flex items-center justify-end gap-1 font-bold ${diff >= 0 ? "text-emerald-600" : "text-red-600"}`}>{diff >= 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />} {marketPrice > 0 ? formatSignedYen(diff) : "—"}</div><span className={`mt-1 block text-[11px] ${diff >= 0 ? "text-emerald-600" : "text-red-600"}`}>{marketPrice > 0 ? `${diffPercent >= 0 ? "+" : ""}${diffPercent.toFixed(1)}% · tổng ${formatYen(diff * quantity)}` : "Chưa đủ dữ liệu"}</span></td><td className="px-5 py-4 text-right"><div className="flex min-w-[160px] flex-col items-end gap-2"><Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => onOpenHistory(product)}><BarChart3 className="mr-1 h-3.5 w-3.5" />Lịch sử giá</Button><Button size="sm" className="h-8 bg-primary text-primary-foreground" onClick={() => onSync(product.id)} disabled={!product.snkrdunkUrl || isSyncing}>{isSyncing ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />} Đồng bộ</Button>{!editingManual ? <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setEditingManual(true)}>Nhập giá thủ công</Button> : <div className="flex gap-1"><Input type="number" min="0" value={manualPrice} onChange={(event) => setManualPrice(event.target.value)} className="h-8 w-24 text-xs" placeholder="Giá" /><Button size="sm" className="h-8 bg-primary px-2 text-xs text-primary-foreground" disabled={isUpdatingPrice} onClick={() => { onUpdatePrice({ id: product.id, marketPrice: parseFloat(manualPrice) || 0 }); setEditingManual(false); }}>Lưu</Button></div>}</div></td></tr>;
}

function PriceMovement24h({ movement }: { movement?: MarketplacePriceMovement24h }) {
  if (!movement?.hasData) return <span className="text-xs text-muted-foreground">—</span>;
  const positive = movement.trend === "up";
  const negative = movement.trend === "down";
  const className = positive ? "text-emerald-500" : negative ? "text-red-500" : "text-muted-foreground";
  return <div className={`flex flex-col items-end ${className}`}><span className="flex items-center gap-1 font-bold">{positive ? <ArrowUpRight className="h-4 w-4" /> : negative ? <ArrowDownRight className="h-4 w-4" /> : null}{formatSignedYen(movement.amount)}</span><span className="mt-1 text-[11px]">{movement.percent >= 0 ? "+" : ""}{movement.percent.toFixed(1)}% · 24h</span></div>;
}

function StatusBadge({ status }: { status: "synced" | "pending" | "unlinked" | "error" }) {
  const config = { synced: { label: "Đã đồng bộ", className: "bg-emerald-100 text-emerald-700", icon: CheckCircle2 }, pending: { label: "Chờ đồng bộ", className: "bg-amber-100 text-amber-700", icon: Clock3 }, unlinked: { label: "Chưa gắn link", className: "bg-red-100 text-red-700", icon: TriangleAlert }, error: { label: "Lỗi đồng bộ", className: "bg-red-100 text-red-700", icon: XCircle } }[status];
  const Icon = config.icon;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${config.className}`}><Icon className="h-3.5 w-3.5" />{config.label}</span>;
}

function ResultStat({ label, value, tone }: { label: string; value: number; tone: "success" | "warning" | "danger" }) {
  const classes = { success: "bg-emerald-50 text-emerald-700", warning: "bg-amber-50 text-amber-700", danger: "bg-red-50 text-red-700" };
  return <div className={`rounded-lg p-3 ${classes[tone]}`}><p className="text-xl font-bold">{value}</p><p className="text-[11px] font-medium">{label}</p></div>;
}

function MobileMarketplaceCard({ product, syncError, movement24h, onSaveUrl, onSync, onUpdatePrice, onOpenHistory, isSavingUrl, isSyncing, isUpdatingPrice }: { product: any; syncError?: string; movement24h?: MarketplacePriceMovement24h; onSaveUrl: (id: number, url: string) => void; onSync: (id: number) => void; onUpdatePrice: (payload: PriceUpdatePayload) => void; onOpenHistory: (product: any) => void; isSavingUrl: boolean; isSyncing: boolean; isUpdatingPrice: boolean }) {
  const [url, setUrl] = useState(product.snkrdunkUrl ?? "");
  const [editingManual, setEditingManual] = useState(false);
  const [manualPrice, setManualPrice] = useState(String(Number(product.marketPrice) || ""));
  const buyPrice = Number(product.buyPrice) || 0;
  const marketPrice = Number(product.marketPrice) || 0;
  const quantity = Number(product.quantity) || 0;
  const diff = marketPrice - buyPrice;
  const diffPercent = buyPrice > 0 ? (diff / buyPrice) * 100 : 0;
  const status = syncError ? "error" : product.snkrdunkUrl ? (product.snkrdunkLastSyncedAt ? "synced" : "pending") : "unlinked";
  const lastSynced = product.snkrdunkLastSyncedAt ? new Date(product.snkrdunkLastSyncedAt).toLocaleString("vi-VN") : null;
  const isCard = product.type === "card";
  return <article className="lx-prow"><div className="flex items-start gap-3"><ProductImageAdjuster entity="product" id={product.id} kind={isCard ? "card" : "box-pack"} src={product.image} alt={product.name} initialZoom={product.imageZoom} initialPositionX={product.imagePositionX} initialPositionY={product.imagePositionY} className="h-[52px] w-[52px] shrink-0 rounded-[14px]" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-1.5"><p className="font-semibold text-foreground">{product.name}</p>{isCard && <RankBadge rank={product.condition} marketPrice={marketPrice} className="ml-1.5" />}</div><p className="mt-1 text-xs capitalize text-muted-foreground">{product.type} · {product.series || "Không có series"} · SL {quantity}</p><p className="mt-1 text-xs text-muted-foreground">Giá mua {formatYen(buyPrice)}</p></div><div className="shrink-0 text-right"><p className="text-[15px] font-bold leading-5 text-foreground">{marketPrice > 0 ? formatYen(marketPrice) : "—"}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{marketPrice > 0 ? "Theo rank đã chọn" : "Chưa có giá"}</p><div className="mt-1 flex justify-end"><PriceMovement24h movement={movement24h} /></div><p className={`mt-1 text-xs font-bold ${diff >= 0 ? "text-emerald-600" : "text-red-600"}`}>{marketPrice > 0 ? formatSignedYen(diff) : "—"}</p></div></div><p className={`mt-2 text-xs ${diff >= 0 ? "text-emerald-600" : "text-red-600"}`}>{marketPrice > 0 ? `${diffPercent >= 0 ? "+" : ""}${diffPercent.toFixed(1)}% · tổng chênh lệch ${formatYen(diff * quantity)}` : "Chưa đủ dữ liệu giá"}</p><div className="mt-3 flex gap-2"><Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="Dán URL SNKRDUNK..." className="h-9 min-w-0 flex-1 bg-background text-xs" aria-label={`URL SNKRDUNK cho ${product.name}`} /><Button size="sm" variant="outline" className="h-9 px-2" onClick={() => onSaveUrl(product.id, url.trim())} disabled={!url.trim() || isSavingUrl} title="Lưu URL SNKRDUNK"><Save className="h-3.5 w-3.5" /></Button>{product.snkrdunkUrl && <a href={product.snkrdunkUrl} target="_blank" rel="noreferrer" className="rounded-md border border-border p-2 text-red-600" title="Mở trang SNKRDUNK"><ExternalLink className="h-4 w-4" /></a>}</div><div className="mt-2 flex items-center justify-between gap-2"><div className="flex min-w-0 flex-col items-start gap-1.5"><StatusBadge status={status} /><span className="min-w-0 text-[11px] text-muted-foreground">{syncError ? syncError : lastSynced ? `Cập nhật ${lastSynced}` : product.snkrdunkUrl ? "Chưa chạy đồng bộ" : "Cần gắn URL cụ thể"}</span></div><Button size="sm" className="h-8 shrink-0 bg-primary text-primary-foreground" onClick={() => onSync(product.id)} disabled={!product.snkrdunkUrl || isSyncing}>{isSyncing ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />} Đồng bộ</Button></div><Button size="sm" variant="outline" className="mt-2 h-8 w-full text-xs" onClick={() => onOpenHistory(product)}><BarChart3 className="mr-1 h-3.5 w-3.5" />Lịch sử giá</Button>{!editingManual ? <Button size="sm" variant="outline" className="mt-2 h-8 w-full text-xs" onClick={() => setEditingManual(true)}>Nhập giá thủ công</Button> : <div className="mt-2 flex gap-2"><Input type="number" min="0" value={manualPrice} onChange={(event) => setManualPrice(event.target.value)} className="h-8 text-xs" placeholder="Giá mới" /><Button size="sm" className="h-8 bg-primary px-3 text-xs text-primary-foreground" disabled={isUpdatingPrice} onClick={() => { onUpdatePrice({ id: product.id, marketPrice: parseFloat(manualPrice) || 0 }); setEditingManual(false); }}>Lưu</Button></div>}</article>;
}
