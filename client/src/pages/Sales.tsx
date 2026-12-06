import { ComboDetails, ComboSaleDialog } from "@/components/ComboSaleDialog";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import "../styles/lucian-ban-hang.css";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Plus, Search, DollarSign, ArrowUpDown, ArrowUp, ArrowDown, ChevronDown, Pencil, Pin, Trash2, X, Eye } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { formatSignedYen, formatYen } from "@shared/formatYen";
import { filterSalesByDateRange, summarizeSales } from "@shared/salesDateFilter";
import { getQuickSaleDateRange, type SaleQuickPeriod } from "@shared/salesQuickDateRange";
import { getSaleLocationSelectValue, resolveSaleLocationSelection } from "@shared/saleLocation";
import SaleProfitDetails from "@/components/SaleProfitDetails";
import { SalePricingPreview } from "@/components/SalePricingPreview";
import { getSaleCostBasis } from "@shared/salePricing";
import SalesReceipt from "@/components/SalesReceipt";
import OfflineSaleDrafts from "@/components/OfflineSaleDrafts";
import { useOfflineInStock, useOnlineStatus } from "@/lib/useOfflineData";
import { addOfflineSaleDraft } from "@/lib/offlineSaleDrafts";
import { useAccountId } from "@/lib/accountContext";

const PLATFORMS = [
  { value: "user", label: "Người Dùng" },
  { value: "snkrdunk", label: "SNKRDUNK" },
  { value: "mercari", label: "Mercari" },
  { value: "yahoo", label: "Yahoo Auction" },
  { value: "shop", label: "Card Shop" },
  { value: "offline", label: "Offline" },
];
const ADD_SALE_LOCATION_VALUE = "__add_sale_location";
// Row art gradients from the approved Lucian sales demo (cycled by row index).
const SALE_ROW_GRADIENTS = ["linear-gradient(140deg,#3D8BFF,#8B6CFF)", "linear-gradient(140deg,#FF7A45,#E5484D)", "linear-gradient(140deg,#FFB547,#FF7A45)", "linear-gradient(140deg,#34C77B,#119C72)", "linear-gradient(140deg,#8B6CFF,#B04FD0)", "linear-gradient(140deg,#22C3A6,#3D8BFF)"];

type SortField = "date" | "price" | "name";
type SortDirection = "asc" | "desc";

export default function Sales() {
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [quickPeriod, setQuickPeriod] = useState<SaleQuickPeriod | null>(null);
  const [sortField, setSortField] = useState<SortField>("date");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [editForm, setEditForm] = useState({ quantity: 1, salePrice: 0, note: "" });
  const [newSale, setNewSale] = useState({
    productId: 0, quantity: 1, salePrice: 0,
    platform: "user" as any, saleLocation: null as string | null, fee: 0, shippingFee: 0, otherCost: 0, note: "", isDamaged: false,
  });
  const [isAddingSaleLocation, setIsAddingSaleLocation] = useState(false);
  const [customSaleLocationName, setCustomSaleLocationName] = useState("");
  const [editingSaleLocation, setEditingSaleLocation] = useState<{ id: number; name: string } | null>(null);
  const [deleteSaleLocationId, setDeleteSaleLocationId] = useState<number | null>(null);

  const accountId = useAccountId();
  const utils = trpc.useUtils();
  const { data: sales, refetch } = trpc.sales.list.useQuery({ search: search || undefined });
  const { data: inventoryProducts, isOfflineSnapshot } = useOfflineInStock();
  const online = useOnlineStatus();
  const [draftsRefreshKey, setDraftsRefreshKey] = useState(0);
  const { data: saleLocations = [] } = trpc.saleLocations.list.useQuery();
  const { data: recentSaleLocations = [] } = trpc.saleLocations.recent.useQuery();

  const invalidateAll = () => {
    utils.sales.comboDetails.invalidate();
    utils.sales.list.invalidate();
    utils.products.list.invalidate();
    utils.products.inStock.invalidate();
    utils.dashboard.stats.invalidate();
    utils.reports.overview.invalidate();
    utils.purchases.list.invalidate();
  };

  const createSale = trpc.sales.create.useMutation({
    onSuccess: () => {
      toast.success("Đã tạo giao dịch bán thành công!");
      setShowAddDialog(false);
      setNewSale({ productId: 0, quantity: 1, salePrice: 0, platform: "user", saleLocation: null, fee: 0, shippingFee: 0, otherCost: 0, note: "", isDamaged: false });
      setFromDate("");
      setToDate("");
      setQuickPeriod(null);
      invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  // Offline: thay vì mất giao dịch, lưu nguyên payload vào bản nháp trên
  // thiết bị để đồng bộ sau (panel "Bản nháp bán offline" ở đầu trang).
  const submitNewSale = () => {
    if (!online) {
      const product = (inventoryProducts ?? []).find((p: any) => p.id === newSale.productId);
      const draft = addOfflineSaleDraft(accountId, { ...newSale }, product?.name ?? `Sản phẩm #${newSale.productId}`);
      if (!draft) {
        toast.error("Không thể lưu bản nháp trên thiết bị này.");
        return;
      }
      toast.success("Đang offline — đã lưu giao dịch vào Bản nháp bán offline. Đồng bộ khi có mạng lại ở đầu trang Bán Hàng.");
      setShowAddDialog(false);
      setNewSale({ productId: 0, quantity: 1, salePrice: 0, platform: "user", saleLocation: null, fee: 0, shippingFee: 0, otherCost: 0, note: "", isDamaged: false });
      setDraftsRefreshKey((value) => value + 1);
      return;
    }
    createSale.mutate(newSale);
  };

  const saveSaleLocation = trpc.saleLocations.create.useMutation({
    onSuccess: (_result, variables) => {
      const name = variables.name.trim();
      setNewSale((current) => ({ ...current, platform: "other", saleLocation: name }));
      setCustomSaleLocationName("");
      setIsAddingSaleLocation(false);
      utils.saleLocations.list.invalidate();
      toast.success(`Đã lưu nơi bán ${name}.`);
    },
    onError: (error) => toast.error(error.message),
  });
  const updateSavedSaleLocation = trpc.saleLocations.update.useMutation({
    onSuccess: (data, { id }) => {
      const previousName = saleLocations.find(location => location.id === id)?.name;
      setNewSale(current => current.saleLocation === previousName ? { ...current, saleLocation: data.name } : current);
      setEditingSaleLocation(null);
      utils.saleLocations.list.invalidate();
      utils.saleLocations.recent.invalidate();
      toast.success("Đã cập nhật nơi bán.");
    },
    onError: (error) => toast.error(error.message),
  });
  const deleteSavedSaleLocation = trpc.saleLocations.delete.useMutation({
    onSuccess: () => { setDeleteSaleLocationId(null); utils.saleLocations.list.invalidate(); utils.saleLocations.recent.invalidate(); toast.success("Đã xóa nơi bán khỏi gợi ý."); },
    onError: (error) => toast.error(error.message),
  });
  const setSavedSaleLocationPinned = trpc.saleLocations.setPinned.useMutation({
    onSuccess: (data) => { utils.saleLocations.list.invalidate(); toast.success(data.isPinned ? "Đã ghim nơi bán lên đầu gợi ý." : "Đã bỏ ghim nơi bán."); },
    onError: (error) => toast.error(error.message),
  });

  const updateSale = trpc.sales.update.useMutation({
    onSuccess: () => {
      toast.success("Đã cập nhật giao dịch bán!");
      setShowEditDialog(false);
      setSelectedSale(null);
      invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteSale = trpc.sales.delete.useMutation({
    onSuccess: () => {
      toast.success("Đã xóa giao dịch bán!");
      setShowDeleteConfirm(false);
      setSelectedSale(null);
      invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleEditClick = (sale: any) => {
    setSelectedSale(sale);
    setEditForm({
      quantity: sale.quantity,
      salePrice: Number(sale.totalRevenue),
      note: sale.note || "",
    });
    setShowEditDialog(true);
  };

  const handleDeleteClick = (sale: any) => {
    setSelectedSale(sale);
    setShowDeleteConfirm(true);
  };

  const handleEditSubmit = () => {
    if (!selectedSale) return;
    updateSale.mutate({
      saleId: selectedSale.id,
      quantity: editForm.quantity,
      salePrice: editForm.salePrice,
      note: editForm.note,
    });
  };

  const handleDeleteConfirm = () => {
    if (!selectedSale) return;
    deleteSale.mutate({ saleId: selectedSale.id });
  };

  const selectedProduct = inventoryProducts?.find((p: any) => p.id === newSale.productId);
  const saleLocationValue = isAddingSaleLocation ? ADD_SALE_LOCATION_VALUE : getSaleLocationSelectValue(newSale.platform, newSale.saleLocation, saleLocations);
  const damagedQuantity = selectedProduct?.damagedQuantity ?? 0;
  const availableQuantity = newSale.isDamaged ? damagedQuantity : (selectedProduct?.quantity ?? 0) - damagedQuantity;
  const costBasis = selectedProduct && newSale.quantity <= availableQuantity
    ? getSaleCostBasis([{ buyPrice: selectedProduct.buyPrice, quantity: newSale.quantity }])
    : null;

  const dateFilteredSales = useMemo(() => filterSalesByDateRange(sales || [], fromDate || undefined, toDate || undefined), [sales, fromDate, toDate]);

  // Sort sales after applying the compact date filter.
  const sortedSales = useMemo(() => {
    if (dateFilteredSales.length === 0) return [];
    const sorted = [...dateFilteredSales].sort((a: any, b: any) => {
      let cmp = 0;
      switch (sortField) {
        case "date":
          cmp = new Date(a.saleDate).getTime() - new Date(b.saleDate).getTime();
          break;
        case "price":
          cmp = Number(a.totalRevenue) - Number(b.totalRevenue);
          break;
        case "name":
          cmp = (a.productName || "").localeCompare(b.productName || "", "vi");
          break;
      }
      return sortDirection === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [dateFilteredSales, sortField, sortDirection]);
  useEffect(() => {
    if (!sortedSales.length || !/^#order-\d+$/.test(window.location.hash)) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [sortedSales]);


  const totals = useMemo(() => summarizeSales(sortedSales), [sortedSales]);
  const hasDateFilter = Boolean(fromDate || toDate);
  const resetDateFilter = () => { setFromDate(""); setToDate(""); setQuickPeriod(null); };
  const applyQuickPeriod = (period: SaleQuickPeriod) => {
    const range = getQuickSaleDateRange(period);
    setFromDate(range.fromDate);
    setToDate(range.toDate);
    setQuickPeriod(period);
  };
  const formatFilterDate = (value: string) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("vi-VN") : "…";

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection(field === "name" ? "asc" : "desc");
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />;
    return sortDirection === "asc"
      ? <ArrowUp className="h-3.5 w-3.5 text-primary" />
      : <ArrowDown className="h-3.5 w-3.5 text-primary" />;
  };

  return (
    <div className="lx-ban-hang space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title-rgb text-2xl font-bold text-foreground">Bán Hàng</h1>
          <p className="text-muted-foreground text-sm mt-1">Quản lý giao dịch bán hàng</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2"><ComboSaleDialog products={inventoryProducts ?? []} online={online} onSaved={invalidateAll} cachedCost={isOfflineSnapshot} />
        <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
          <DialogTrigger asChild>
            <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
              <Plus className="h-4 w-4 mr-2" />
              <span className="rgb-action-label">Tạo giao dịch bán</span>
            </Button>
          </DialogTrigger>
          <DialogContent className="grid-cols-1 max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Tạo giao dịch bán</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label>Chọn sản phẩm từ kho</Label>
                <Select value={newSale.productId ? String(newSale.productId) : ""} onValueChange={(v) => setNewSale(p => ({ ...p, productId: parseInt(v), isDamaged: false }))}>
                  <SelectTrigger className="w-full *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"><SelectValue placeholder="Chọn sản phẩm..." /></SelectTrigger>
                  <SelectContent className="max-w-(--radix-select-content-available-width)">
                    {inventoryProducts?.map((p: any) => (
                      <SelectItem key={p.id} value={String(p.id)} className="[overflow-wrap:anywhere]">
                        {p.name} ({p.type}) · SL: {p.quantity} · {formatYen(Number(p.buyPrice))}/SP{p.damagedQuantity > 0 ? ` (${p.damagedQuantity} hỏng)` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedProduct && (
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <p>Tồn kho: {selectedProduct.quantity} × {formatYen(Number(selectedProduct.buyPrice))}/SP · Tổng vốn {formatYen(Number(selectedProduct.buyPrice) * Number(selectedProduct.quantity || 0))}</p>
                    {selectedProduct.damagedQuantity > 0 && (
                      <p className="text-red-400 flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        Hàng hỏng: {selectedProduct.damagedQuantity} (có thể bán dạng rác với giá thấp hơn)
                      </p>
                    )}
                  </div>
                )}
              </div>
              {/* Toggle for selling damaged products */}
              {selectedProduct && selectedProduct.damagedQuantity > 0 && (
                <div className="flex items-center justify-between p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-red-400" />
                    <span className="text-sm text-red-400 font-medium">Bán hàng hỏng/rác</span>
                  </div>
                  <Switch
                    checked={newSale.isDamaged}
                    onCheckedChange={(checked) => setNewSale(p => ({ ...p, isDamaged: checked }))}
                  />
                </div>
              )}
              {newSale.isDamaged && selectedProduct && (
                <p className="text-xs text-red-400">
                  Đang bán từ kho hàng hỏng. Số lượng hỏng có sẵn: {selectedProduct.damagedQuantity}
                </p>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="new-sale-quantity">Số lượng bán</Label>
                  <Input id="new-sale-quantity" type="number" min={1} max={availableQuantity || 999} value={newSale.quantity} onChange={(e) => setNewSale(p => ({ ...p, quantity: parseInt(e.target.value) || 1 }))} />
                </div>
             <div className="space-y-2">
                  <Label htmlFor="new-sale-price">Tổng giá bán (¥)</Label>
                  <Input id="new-sale-price" type="number" min={0} value={newSale.salePrice} onChange={(e) => setNewSale(p => ({ ...p, salePrice: parseFloat(e.target.value) || 0 }))} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-sale-location">Nơi bán</Label>
                {recentSaleLocations.length > 0 && (
                  <div className="flex min-w-0 flex-wrap gap-1.5">
                    <span className="w-full text-xs text-muted-foreground">Dùng gần đây</span>
                    {recentSaleLocations.map(location => {
                      const label = location.saleLocation || PLATFORMS.find(platform => platform.value === location.platform)?.label || location.name;
                      return (
                        <Button key={`${location.platform}-${location.saleLocation || ""}`} type="button" size="sm" variant="outline"
                          className="h-8 min-w-0 max-w-full border-sky-400/40 px-2 text-xs text-sky-100 hover:bg-sky-500/15" title={label}
                          onClick={() => {
                            setIsAddingSaleLocation(false);
                            setNewSale(current => ({ ...current, platform: location.platform, saleLocation: location.saleLocation }));
                          }}
                        >
                          <span className="min-w-0 truncate">{label}</span>
                        </Button>
                      );
                    })}
                  </div>
                )}
                <Select value={saleLocationValue} onValueChange={(v) => {
                  if (v === ADD_SALE_LOCATION_VALUE) {
                    setIsAddingSaleLocation(true);
                    setNewSale((current) => ({ ...current, platform: "other", saleLocation: null }));
                    return;
                  }
                  setIsAddingSaleLocation(false);
                  setNewSale((current) => ({ ...current, ...resolveSaleLocationSelection(v, saleLocations) }));
                }}>
                  <SelectTrigger id="new-sale-location" className="w-full *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-w-(--radix-select-content-available-width)">
                    {PLATFORMS.map(pl => (
                      <SelectItem key={pl.value} value={`platform:${pl.value}`}>{pl.label}</SelectItem>
                    ))}
                    {saleLocations.length > 0 && <div className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground">Nơi bán của bạn</div>}
                    {saleLocations.map(location => <SelectItem key={location.id} value={`location:${location.id}`} className="[overflow-wrap:anywhere]">{location.name}{location.useCount ? ` · ${location.useCount} lần` : ""}</SelectItem>)}
                    <SelectItem value={ADD_SALE_LOCATION_VALUE}>+ Thêm nơi bán</SelectItem>
                  </SelectContent>
                </Select>
                {isAddingSaleLocation && <div className="flex gap-2"><Input value={customSaleLocationName} onChange={(event) => setCustomSaleLocationName(event.target.value)} placeholder="Nhập tên nơi bán..." /><Button type="button" variant="outline" className="shrink-0" disabled={!customSaleLocationName.trim() || saveSaleLocation.isPending} onClick={() => saveSaleLocation.mutate({ name: customSaleLocationName.trim() })}>{saveSaleLocation.isPending ? "Đang lưu..." : "Lưu & chọn"}</Button></div>}
                {saleLocations.length > 0 && (
                  <Collapsible className="rounded-lg border bg-card/60">
                    <CollapsibleTrigger asChild>
                      <Button type="button" variant="ghost" size="sm" className="group/locations w-full justify-between px-3">
                        Quản lý nơi bán
                        <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]/locations:rotate-180" aria-hidden="true" />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <ul className="divide-y border-t px-2">
                        {saleLocations.map(location => (
                          <li key={location.id} className="flex min-w-0 items-center gap-1 py-1.5">
                            {editingSaleLocation?.id === location.id ? (
                              <>
                                <Input className="h-8 min-w-0 flex-1" aria-label="Tên nơi bán" maxLength={120} value={editingSaleLocation.name}
                                  onChange={event => setEditingSaleLocation({ id: location.id, name: event.target.value })} />
                                <Button type="button" size="sm" disabled={!editingSaleLocation.name.trim() || updateSavedSaleLocation.isPending}
                                  onClick={() => updateSavedSaleLocation.mutate({ id: location.id, name: editingSaleLocation.name.trim() })}>Lưu</Button>
                                <Button type="button" size="sm" variant="ghost" onClick={() => setEditingSaleLocation(null)}>Hủy</Button>
                              </>
                            ) : (
                              <>
                                <Button type="button" size="sm" variant="ghost" className="h-auto min-w-0 flex-1 flex-col items-start gap-0.5 px-1.5 text-left" title={location.name}
                                  onClick={() => {
                                    setIsAddingSaleLocation(false);
                                    setNewSale(current => ({ ...current, platform: "other", saleLocation: location.name }));
                                  }}>
                                  <span className="w-full truncate">{location.name}</span>
                                  <span className="text-xs font-normal text-muted-foreground">{location.useCount} lần</span>
                                </Button>
                                <Button type="button" size="icon-sm" variant="ghost" className={location.isPinned ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground"}
                                  aria-label={`${location.isPinned ? "Bỏ ghim" : "Ghim"} ${location.name}`} aria-pressed={Boolean(location.isPinned)}
                                  disabled={setSavedSaleLocationPinned.isPending} onClick={() => setSavedSaleLocationPinned.mutate({ id: location.id, isPinned: !Boolean(location.isPinned) })}>
                                  <Pin className={location.isPinned ? "size-4 fill-current" : "size-4"} aria-hidden="true" />
                                </Button>
                                <Button type="button" size="icon-sm" variant="ghost" aria-label={`Sửa ${location.name}`}
                                  onClick={() => setEditingSaleLocation({ id: location.id, name: location.name })}>
                                  <Pencil className="size-4" aria-hidden="true" />
                                </Button>
                                <Button type="button" size="icon-sm" variant="ghost" className="text-red-700 dark:text-red-300" aria-label={`Xóa ${location.name}`}
                                  onClick={() => setDeleteSaleLocationId(location.id)}>
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </Button>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </div>
              <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="new-sale-fee">Phí sàn (¥)</Label>
                  <Input id="new-sale-fee" type="number" min={0} value={newSale.fee} onChange={(e) => setNewSale(p => ({ ...p, fee: parseFloat(e.target.value) || 0 }))} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-sale-shipping-fee">Phí vận chuyển (¥)</Label>
                  <Input id="new-sale-shipping-fee" type="number" min={0} value={newSale.shippingFee} onChange={(e) => setNewSale(p => ({ ...p, shippingFee: parseFloat(e.target.value) || 0 }))} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-sale-other-cost">Chi phí khác (¥)</Label>
                  <Input id="new-sale-other-cost" type="number" min={0} value={newSale.otherCost} onChange={(e) => setNewSale(p => ({ ...p, otherCost: parseFloat(e.target.value) || 0 }))} />
                </div>
              </div>
              <SalePricingPreview
                pricing={{ totalRevenue: newSale.salePrice, fee: newSale.fee, shippingFee: newSale.shippingFee, otherCost: newSale.otherCost }}
                costBasis={costBasis}
                quantity={newSale.quantity}
                cachedCost={isOfflineSnapshot || !online}
              />
              <div className="space-y-2">
                <Label>Ghi chú</Label>
                <Textarea value={newSale.note} onChange={(e) => setNewSale(p => ({ ...p, note: e.target.value }))} placeholder="VD: Bán cho khách quen..." />
              </div>
              <Button
                className="w-full"
                onClick={submitNewSale}
                disabled={!newSale.productId || !newSale.salePrice || isAddingSaleLocation || createSale.isPending}
              >
                {createSale.isPending ? "Đang lưu..." : online ? "Lưu giao dịch bán" : "Lưu nháp (đang offline)"}
              </Button>
            </div>
          </DialogContent>
        </Dialog></div>
        <AlertDialog open={deleteSaleLocationId !== null} onOpenChange={(open) => !open && setDeleteSaleLocationId(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Xóa nơi bán tự thêm?</AlertDialogTitle><AlertDialogDescription>Nơi bán sẽ bị bỏ khỏi gợi ý. Lịch sử giao dịch bán cũ không bị thay đổi.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Hủy</AlertDialogCancel><AlertDialogAction className="bg-red-600 hover:bg-red-700" disabled={deleteSavedSaleLocation.isPending} onClick={() => deleteSaleLocationId && deleteSavedSaleLocation.mutate({ id: deleteSaleLocationId })}>Xóa nơi bán</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
      </div>

      <OfflineSaleDrafts refreshKey={draftsRefreshKey} />

      <SalesPeriodSummary sales={sales ?? []} activePeriod={quickPeriod} onSelectPeriod={applyQuickPeriod} />

      {/* Compact filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card/60 p-3 shadow-sm">
        <div className="flex flex-wrap items-end justify-center gap-2 sm:justify-start">
          <div className="w-[124px] sm:w-[170px]"><Label htmlFor="sales-from-date" className="mb-1 block text-[11px] text-muted-foreground">Từ ngày</Label><div className="relative"><Input id="sales-from-date" type="date" value={fromDate} max={toDate || undefined} onChange={(event) => { setFromDate(event.target.value); setQuickPeriod(null); }} className={`sales-date-input h-8 px-2 text-xs ${fromDate ? "" : "text-transparent"}`} aria-label="Từ ngày" /><span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-2 flex items-center text-xs text-muted-foreground ${fromDate ? "hidden" : ""}`}>Chọn ngày</span></div></div>
          <div className="w-[124px] sm:w-[170px]"><Label htmlFor="sales-to-date" className="mb-1 block text-[11px] text-muted-foreground">Đến ngày</Label><div className="relative"><Input id="sales-to-date" type="date" value={toDate} min={fromDate || undefined} onChange={(event) => { setToDate(event.target.value); setQuickPeriod(null); }} className={`sales-date-input h-8 px-2 text-xs ${toDate ? "" : "text-transparent"}`} aria-label="Đến ngày" /><span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-2 flex items-center text-xs text-muted-foreground ${toDate ? "hidden" : ""}`}>Chọn ngày</span></div></div>
          {hasDateFilter && <Button type="button" variant="ghost" size="sm" className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground" onClick={resetDateFilter}><X className="mr-1 h-3.5 w-3.5" />Xóa ngày</Button>}
          <div className="flex items-center rounded-md bg-muted/60 px-2.5 py-2 text-xs text-muted-foreground sm:ml-auto">{hasDateFilter ? `${formatFilterDate(fromDate)} — ${formatFilterDate(toDate)}` : "Tất cả thời gian"}</div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Tìm kiếm giao dịch bán..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground mr-1">Sắp xếp:</span>
          <Button
            variant={sortField === "date" ? "secondary" : "ghost"}
            size="sm"
            className="h-8 px-2.5 text-xs gap-1"
            onClick={() => toggleSort("date")}
          >
            Ngày <SortIcon field="date" />
          </Button>
          <Button
            variant={sortField === "price" ? "secondary" : "ghost"}
            size="sm"
            className="h-8 px-2.5 text-xs gap-1"
            onClick={() => toggleSort("price")}
          >
            Giá <SortIcon field="price" />
          </Button>
          <Button
            variant={sortField === "name" ? "secondary" : "ghost"}
            size="sm"
            className="h-8 px-2.5 text-xs gap-1"
            onClick={() => toggleSort("name")}
          >
            Tên <SortIcon field="name" />
          </Button>
        </div>
        </div>
      </div>

      {/* Sales List */}
      {sortedSales.length === 0 ? (
        <div className="text-center py-16">
          <DollarSign className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
          <h3 className="text-lg font-medium text-muted-foreground">Chưa có giao dịch bán nào</h3>
          <p className="text-sm text-muted-foreground/70 mt-1">Bấm "Tạo giao dịch bán" để bắt đầu</p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedSales.map((sale: any, index: number) => (
            <div key={sale.id} id={`order-${sale.id}`} className="srow target:ring-2 target:ring-primary" style={{ display: "block" }}>
              <div className="lx-srow-top">
                <span className="srow-art" style={{ "--g": SALE_ROW_GRADIENTS[index % SALE_ROW_GRADIENTS.length] } as CSSProperties} aria-hidden="true" />
                <div className="srow-main">
                  <a className="mr-2 text-xs underline" href={`/giao-hang?don=${sale.id}`}>Giao hàng</a>
                  {sale.comboId && <ComboDetails id={sale.comboId} />}
                  <b>{sale.productName || 'Sản phẩm'}</b>
                  <small>
                    {new Date(sale.saleDate).toLocaleDateString('vi-VN')}
                    {" · "}
                    {sale.saleLocation || PLATFORMS.find(p => p.value === sale.platform)?.label || sale.platform}
                  </small>
                  <small>Đã bán {sale.quantity} cái · {formatYen(sale.quantity > 0 ? Math.round(Number(sale.totalRevenue) / sale.quantity) : 0)} / cái</small>
                </div>
                <div className="srow-right">
                  <div className="srow-price">{formatYen(Number(sale.totalRevenue))}</div>
                  <span className={`profit${Number(sale.profit) < 0 ? " neg" : ""}`}>
                    {formatSignedYen(Number(sale.profit))}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-muted-foreground hover:text-blue-400" onClick={() => handleEditClick(sale)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-muted-foreground hover:text-green-400" onClick={() => { setSelectedSale(sale); setShowReceipt(true); }}>
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-muted-foreground hover:text-red-400" onClick={() => handleDeleteClick(sale)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <SaleProfitDetails sale={sale} />
            </div>
          ))}

          {/* Total Summary */}
          <div className="lx-sumcard">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <DollarSign className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-primary">Tổng kết</p>
                    <p className="text-xs text-muted-foreground">
                      {totals.transactionCount} giao dịch trong khoảng đang xem
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-5 gap-y-2 text-right sm:grid-cols-4">
                  <div><p className="font-bold text-base text-primary">{totals.totalQuantity}</p><p className="text-[11px] text-muted-foreground">Số lượng đã bán</p></div>
                  <div><p className="font-bold text-base text-primary">{formatYen(totals.totalRevenue)}</p><p className="text-[11px] text-muted-foreground">Tổng doanh thu</p></div>
                  <div><p className="font-bold text-base text-amber-400">{formatYen(totals.totalCostBasis)}</p><p className="text-[11px] text-muted-foreground">Giá vốn đã mua</p></div>
                  <div><p className={`font-bold text-sm ${totals.totalProfit >= 0 ? 'text-green-400' : 'text-red-400'}`}>{formatSignedYen(totals.totalProfit)}</p><p className="text-[11px] text-muted-foreground">Lợi nhuận</p></div>
                </div>
              </div>
              <div className="mt-4 border-t border-border pt-3"><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Chi tiết sản phẩm đã bán</p><div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">{totals.products.map((product) => <div key={product.key} className="flex items-center justify-between gap-3 rounded-md bg-muted/40 px-2.5 py-2 text-xs"><div className="min-w-0"><p className="truncate font-semibold text-foreground">{product.productName}</p><p className="mt-0.5 text-muted-foreground">{product.transactionCount} giao dịch · {product.quantity} cái</p><p className="mt-0.5 text-amber-400">Giá vốn: {formatYen(product.totalCostBasis)} · {formatYen(product.averageUnitCost)} / cái</p></div><div className="shrink-0 text-right"><p className="font-semibold text-foreground">{formatYen(product.totalRevenue)}</p><p className="mt-0.5 text-muted-foreground">Bán: {formatYen(product.averageUnitPrice)} / cái</p></div></div>)}</div></div>
          </div>
       </div>
      )}

      <SalesReceipt 
        isOpen={showReceipt} 
        onClose={() => setShowReceipt(false)} 
        saleData={selectedSale} 
      />

      {/* Edit Sale Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>✏️ Sửa giao dịch bán</DialogTitle>
          </DialogHeader>
          {selectedSale && (
            <div className="space-y-4 mt-4">
              <div className="p-3 bg-secondary/50 rounded-lg">
                <p className="text-sm font-medium">{selectedSale.productName}</p>
                <p className="text-xs text-muted-foreground">
                  Ngày: {new Date(selectedSale.saleDate).toLocaleDateString('vi-VN')} (không thể sửa)
                </p>
                <p className="text-xs text-muted-foreground">
                  Nền tảng: {PLATFORMS.find(p => p.value === selectedSale.platform)?.label || selectedSale.platform} (không thể sửa)
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Số lượng bán</Label>
                  <Input type="number" min={1} value={editForm.quantity} onChange={(e) => setEditForm(f => ({ ...f, quantity: parseInt(e.target.value) || 1 }))} />
                </div>
               <div className="space-y-2">
                  <Label>Tổng giá bán (¥)</Label>
                  <Input type="number" min={0} value={editForm.salePrice} onChange={(e) => setEditForm(f => ({ ...f, salePrice: parseFloat(e.target.value) || 0 }))} />
                </div>
              </div>
              {editForm.quantity > 0 && editForm.salePrice > 0 && (
                <div className="p-2 bg-secondary/30 rounded text-xs text-muted-foreground">
                  Giá bán/SP: {formatYen(Math.round(editForm.salePrice / editForm.quantity))}
                </div>
              )}
              <div className="space-y-2">
                <Label>Ghi chú</Label>
                <Textarea value={editForm.note} onChange={(e) => setEditForm(f => ({ ...f, note: e.target.value }))} />
              </div>
              <Button className="w-full" onClick={handleEditSubmit} disabled={updateSale.isPending}>
                {updateSale.isPending ? "Đang lưu..." : "Lưu thay đổi"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>🗑 Bạn có chắc muốn xóa giao dịch này?</AlertDialogTitle>
            <AlertDialogDescription>
              {selectedSale && (
                <span>
                  Giao dịch bán <strong>{selectedSale.productName}</strong> ({selectedSale.quantity} SP - {formatYen(Number(selectedSale.totalRevenue))}) sẽ bị xóa. Số lượng sẽ được hoàn lại vào kho.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteConfirm}
              disabled={deleteSale.isPending}
            >
              {deleteSale.isPending ? "Đang xóa..." : "Xóa"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lucian UX/UI Prompt #047 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#047
// Period segmented control as the page's revenue summary. Picking a period
// also applies the page's quick date filter (the same ranges the old quick
// buttons applied). All figures are computed from the sales already loaded
// for the page: revenue of the period, % change vs the previous equal-length
// period, and the chart line from 14 equal time buckets of real revenue.
// The count-up / chart-morph tween follows the element's script (750ms,
// easeOutQuart); the label and change chip are rendered by React, the number,
// % text and chart paths are painted by the effect — never both.
// ---------------------------------------------------------------------------

const PERIOD_OPTIONS: ReadonlyArray<{ key: SaleQuickPeriod; label: string }> = [
  { key: "today", label: "Hôm nay" },
  { key: "week", label: "Tuần này" },
  { key: "month", label: "Tháng này" },
];
const PERIOD_BUCKETS = 14;

type PeriodStat = { label: string; value: number; pct: number; pts: number[] };

function toDateInputValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function computePeriodStat(sales: any[], period: SaleQuickPeriod): PeriodStat {
  const range = getQuickSaleDateRange(period);
  const current = filterSalesByDateRange(sales, range.fromDate, range.toDate);
  const value = summarizeSales(current).totalRevenue;

  const from = new Date(`${range.fromDate}T00:00:00`);
  const to = new Date(`${range.toDate}T00:00:00`);
  const days = Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
  const prevTo = new Date(from);
  prevTo.setDate(prevTo.getDate() - 1);
  const prevFrom = new Date(prevTo);
  prevFrom.setDate(prevFrom.getDate() - (days - 1));
  const prevValue = summarizeSales(filterSalesByDateRange(sales, toDateInputValue(prevFrom), toDateInputValue(prevTo))).totalRevenue;
  const pct = prevValue > 0 ? ((value - prevValue) / prevValue) * 100 : 0;

  const span = (days * 86400000) / PERIOD_BUCKETS;
  const buckets = new Array<number>(PERIOD_BUCKETS).fill(0);
  current.forEach((sale: any) => {
    const t = new Date(sale.saleDate).getTime();
    if (Number.isNaN(t)) return;
    const i = Math.min(PERIOD_BUCKETS - 1, Math.max(0, Math.floor((t - from.getTime()) / span)));
    buckets[i] += Number(sale.totalRevenue || 0);
  });
  const max = Math.max(...buckets);
  const pts = buckets.map((b) => (max > 0 ? 0.15 + (b / max) * 0.8 : 0.15));

  const label = period === "today"
    ? `Doanh thu hôm nay · ${String(to.getDate()).padStart(2, "0")}/${String(to.getMonth() + 1).padStart(2, "0")}`
    : period === "week"
      ? "Doanh thu tuần này"
      : `Doanh thu tháng ${to.getMonth() + 1} (đến nay)`;
  return { label, value, pct, pts };
}

function SalesPeriodSummary({ sales, activePeriod, onSelectPeriod }: {
  sales: any[];
  activePeriod: SaleQuickPeriod | null;
  onSelectPeriod: (period: SaleQuickPeriod) => void;
}) {
  const [periodIdx, setPeriodIdx] = useState(2);
  const rootRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef<{ v: number; p: number; pts: number[] } | null>(null);
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const stats = useMemo(() => PERIOD_OPTIONS.map((option) => computePeriodStat(sales, option.key)), [sales]);
  const data = stats[periodIdx];

  // Follow the page filter when it is set from elsewhere (e.g. a segment
  // click already matches; a reset leaves the summary on its last period).
  useEffect(() => {
    if (!activePeriod) return;
    const i = PERIOD_OPTIONS.findIndex((option) => option.key === activePeriod);
    if (i >= 0) setPeriodIdx(i);
  }, [activePeriod]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const seg = root.querySelector<HTMLElement>(".u047-seg");
    const knob = root.querySelector<HTMLElement>(".u047-knob");
    const opts = Array.from(root.querySelectorAll<HTMLElement>(".u047-opt"));
    const num = root.querySelector<HTMLElement>(".u047-num");
    const pct = root.querySelector<HTMLElement>(".u047-chg > span");
    const area = root.querySelector<SVGPathElement>(".u047-area");
    const line = root.querySelector<SVGPathElement>(".u047-line");
    const dot = root.querySelector<SVGCircleElement>(".u047-dot");
    const halo = root.querySelector<SVGCircleElement>(".u047-halo");
    if (!seg || !knob || !num || !pct || !area || !line || !dot || !halo) return;

    const target = stats[periodIdx];
    if (!shownRef.current) shownRef.current = { v: 0, p: 0, pts: target.pts.map(() => 0.15) };

    const place = () => {
      const o = opts[periodIdx];
      if (!o) return;
      knob.style.setProperty("--l", `${o.offsetLeft}px`);
      knob.style.setProperty("--r", `${seg.clientWidth - o.offsetLeft - o.offsetWidth}px`);
    };
    place();

    const xy = (pts: number[]) => pts.map((v, i) => [i * 350 / (pts.length - 1), 140 - Math.max(0.05, Math.min(0.98, v)) * 120] as const);
    const path = (p: ReadonlyArray<readonly [number, number]>) => {
      let d = `M${p[0][0]},${p[0][1]}`;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
        d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)},${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)},${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`;
      }
      return d;
    };
    const paint = (shown: { v: number; p: number; pts: number[] }) => {
      const points = xy(shown.pts);
      const d = path(points);
      const last = points[points.length - 1];
      line.setAttribute("d", d);
      area.setAttribute("d", `${d}L350,150L0,150Z`);
      dot.setAttribute("cx", String(last[0]));
      dot.setAttribute("cy", String(last[1]));
      halo.setAttribute("cx", String(last[0]));
      halo.setAttribute("cy", String(last[1]));
      num.textContent = formatYen(Math.round(shown.v));
      pct.textContent = `${Math.abs(shown.p).toFixed(1)}%`;
    };

    let raf = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      shownRef.current = { v: target.value, p: target.pct, pts: target.pts.slice() };
      paint(shownRef.current);
    } else {
      const from = { v: shownRef.current.v, p: shownRef.current.p, pts: shownRef.current.pts.slice() };
      const duration = 750;
      let t0 = 0;
      const step = (now: number) => {
        if (!root.isConnected) return;
        if (!t0) t0 = now;
        const k = Math.min(1, (now - t0) / duration);
        const e = 1 - Math.pow(1 - k, 4);
        const shown = {
          v: from.v + (target.value - from.v) * e,
          p: from.p + (target.pct - from.p) * e,
          pts: from.pts.map((v, i) => v + (target.pts[i] - v) * e),
        };
        shownRef.current = shown;
        paint(shown);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    window.addEventListener("resize", place);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", place); };
  }, [stats, periodIdx]);

  const select = (i: number, focus = false) => {
    const seg = rootRef.current?.querySelector(".u047-seg");
    if (seg && i !== periodIdx) {
      seg.classList.toggle("go-r", i > periodIdx);
      seg.classList.toggle("go-l", i < periodIdx);
    }
    setPeriodIdx(i);
    onSelectPeriod(PERIOD_OPTIONS[i].key);
    if (focus) rootRef.current?.querySelectorAll<HTMLElement>(".u047-opt")[i]?.focus();
  };
  const handleKeyDown = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (d) { e.preventDefault(); select((i + d + PERIOD_OPTIONS.length) % PERIOD_OPTIONS.length, true); }
  };

  return (
    <div ref={rootRef} className="ux u047">
      <div className="u047-seg" role="radiogroup" aria-label="Kỳ doanh thu">
        <span className="u047-knob" aria-hidden="true" />
        {PERIOD_OPTIONS.map((option, i) => (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={periodIdx === i}
            tabIndex={periodIdx === i ? 0 : -1}
            className="u047-opt"
            onClick={() => select(i)}
            onKeyDown={(e) => handleKeyDown(e, i)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="u047-lab">{data.label}</div>
      <div className="u047-row" aria-live="polite">
        <span className="u047-num">{formatYen(0)}</span>
        <span className={`u047-chg${data.pct < 0 ? " down" : ""}`} aria-label={`${data.pct < 0 ? "Giảm" : "Tăng"} ${Math.abs(data.pct).toFixed(1)}% so với kỳ trước`}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5L6 4l3.5 3.5" /></svg>
          <span />
        </span>
      </div>
      <div className="u047-chart" aria-hidden="true">
        <svg viewBox="0 0 350 150" preserveAspectRatio="xMidYMax meet">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: "var(--ux-accent)", stopOpacity: 0.28 }} />
              <stop offset="1" style={{ stopColor: "var(--ux-accent)", stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          <g className="u047-grid"><line x1="0" x2="350" y1="40" y2="40" /><line x1="0" x2="350" y1="85" y2="85" /></g>
          <path className="u047-area" fill={`url(#${gradientId})`} />
          <path className="u047-line" />
          <circle className="u047-halo" r="9" />
          <circle className="u047-dot" r="5.5" />
        </svg>
      </div>
    </div>
  );
}
