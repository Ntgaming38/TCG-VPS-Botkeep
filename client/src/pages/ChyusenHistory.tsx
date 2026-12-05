import { useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation } from "wouter";
import { CheckCircle2, Gift, History, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { trpc } from "@/lib/trpc";
import "../styles/lucian-lich-su-chyusen.css";
import {
  formatChyusenResultDate,
  getChyusenResultOutcome,
  summarizeChyusenResultHistory,
  type ChyusenResultOutcome,
} from "@shared/chyusenResultHistory";

const OUTCOME_FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "won", label: "Đã trúng" },
  { value: "lost", label: "Trượt" },
  { value: "cancelled", label: "Hủy" },
] as const;

type OutcomeFilter = typeof OUTCOME_FILTERS[number]["value"];

function displayChyusenShop(entry: { shop?: string | null; customShopName?: string | null }) {
  return entry.customShopName?.trim() || entry.shop?.trim() || "Khác";
}

/* Dot/tag colours per outcome, from the approved #271 demo adaptation. */
const OUTCOME_COLORS: Record<ChyusenResultOutcome, string> = {
  won: "#D9A404",
  lost: "#8A93A6",
  cancelled: "#E5484D",
};

const OUTCOME_LABELS: Record<ChyusenResultOutcome, string> = {
  won: "Đã trúng",
  lost: "Trượt",
  cancelled: "Hủy",
};

/* Lucian #440 first-run empty state with the page's real copy. */
function ChyusenHistoryEmptyState() {
  const burst = [
    { a: "-60deg", c: "var(--ux-warn)" },
    { a: "-25deg", c: "var(--ux-mint)" },
    { a: "10deg", c: "var(--ux-accent-2)" },
    { a: "45deg", c: "var(--ux-warn)" },
    { a: "-95deg", c: "var(--ux-accent)" },
    { a: "80deg", c: "var(--ux-mint)" },
  ];
  return (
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
        <span className="u440-burst">{burst.map((dot) => <i key={dot.a} style={{ "--a": dot.a, "--c": dot.c } as CSSProperties} />)}</span>
      </div>
      <div className="u440-h"><b>Chưa có lượt nào có kết quả</b></div>
      <p className="u440-sub">Khi bạn xác nhận Đã trúng, Trượt hoặc Hủy một lượt Chūsen, lượt đó sẽ xuất hiện tại đây.</p>
      <Link href="/chyusen" className="u440-go"><span>Đến trang Chūsen</span></Link>
    </div>
  );
}

export default function ChyusenHistory() {
  const { data: entries = [], isLoading } = trpc.chyusen.resultHistory.useQuery();
  const utils = trpc.useUtils();
  const [, setLocation] = useLocation();
  const [filter, setFilter] = useState<OutcomeFilter>("all");
  const [search, setSearch] = useState("");
  const [undoPurchaseEntry, setUndoPurchaseEntry] = useState<any | null>(null);

  const invalidate = () => {
    utils.chyusen.resultHistory.invalidate();
    utils.chyusen.list.invalidate();
    utils.trash.list.invalidate();
    utils.dashboard.stats.invalidate();
  };

  const purchaseDraft = trpc.chyusen.purchaseDraft.useMutation({
    onSuccess: (data) => {
      localStorage.setItem("tcg-manager-chyusen-purchase-draft", JSON.stringify(data));
      setLocation("/mua-hang");
    },
    onError: (error) => toast.error(error.message),
  });
  const markPurchaseCreated = trpc.chyusen.markPurchaseCreated.useMutation({
    onSuccess: () => {
      toast.success("Đã xác nhận mua hàng. Chyusen đã hoàn tất.");
      invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const undoPurchaseCreated = trpc.chyusen.undoPurchaseCreated.useMutation({
    onSuccess: () => {
      toast.success("Đã hoàn tác xác nhận mua hàng. Chyusen đã quay lại danh sách theo dõi.");
      setUndoPurchaseEntry(null);
      invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const undoWon = trpc.chyusen.undoWon.useMutation({
    onSuccess: () => {
      toast.success("Đã hoàn tác trạng thái Đã trúng. Chyusen quay lại Đã đăng ký.");
      invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const setParticipation = trpc.chyusen.setParticipation.useMutation({
    onSuccess: (data: any) => {
      toast.success(data?.trashed ? "Đã trượt. Chyusen đã được chuyển vào Thùng rác." : "Đã cập nhật trạng thái.");
      invalidate();
    },
    onError: (error) => toast.error(error.message),
  });


  const historyRows = useMemo(() => {
    return (entries as any[])
      .map((entry) => ({ entry, outcome: getChyusenResultOutcome(entry) }))
      .filter((row): row is { entry: any; outcome: ChyusenResultOutcome } => row.outcome !== null);
  }, [entries]);

  const stats = useMemo(
    () => summarizeChyusenResultHistory(historyRows.map((row) => row.outcome)),
    [historyRows],
  );

  const visibleRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const matched = historyRows.filter((row) => {
      const matchesFilter = filter === "all" || row.outcome === filter;
      const matchesSearch =
        !normalizedSearch ||
        [row.entry.title, row.entry.productName, row.entry.shop, row.entry.customShopName, row.entry.series].some((value) =>
          String(value || "").toLowerCase().includes(normalizedSearch),
        );
      return matchesFilter && matchesSearch;
    });
    return matched.sort((a, b) => {
      // Mặc định: ngày có kết quả gần nhất trước.
      const left = new Date(a.entry.resultDate ?? a.entry.createdAt).getTime();
      const right = new Date(b.entry.resultDate ?? b.entry.createdAt).getTime();
      if (right !== left) return right - left;
      return Number(b.entry.id) - Number(a.entry.id);
    });
  }, [historyRows, filter, search]);

  /* Lucian #271 filter chips driving the real outcome filter (replaces the
     old Select). The four chips share equal widths, so the pill glides with
     the original element's fixed-formula transform; arrow keys move the
     selection, as in the element's script. */
  const chipRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeFilterIndex = Math.max(0, OUTCOME_FILTERS.findIndex((option) => option.value === filter));
  const outcomeCount = (value: OutcomeFilter) => (value === "all" ? stats.total : stats[value]);
  const pickOutcomeFilter = (index: number, focus: boolean) => {
    setFilter(OUTCOME_FILTERS[index].value);
    if (focus) chipRefs.current[index]?.focus();
  };

  return (
    <div className="lx-lich-su-chyusen space-y-6">
      <div>
        <div className="flex items-center gap-3">
          <History className="h-7 w-7 text-red-600" />
          <h1 className="page-title-rgb text-2xl font-bold text-foreground">Lịch sử Chūsen</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Các lượt Chūsen đã có kết quả: Đã trúng, Trượt hoặc Hủy. Lượt chưa có kết quả không xuất hiện tại đây.
        </p>
      </div>

      <div className="stats">
        <div className="stat"><span>Tổng lượt</span><b>{stats.total}</b></div>
        <div className="stat"><span>Đã trúng</span><b className="gold">{stats.won}</b></div>
        <div className="stat"><span>Trượt</span><b>{stats.lost}</b></div>
        <div className="stat"><span>Hủy</span><b className="red">{stats.cancelled}</b></div>
        <div className="stat wide"><span>Tỷ lệ trúng</span><b className="mint">{stats.winRate === null ? "—" : `${Math.round(stats.winRate * 1000) / 10}%`}</b>{stats.winRate === null && <p className="stat-note">Chưa có lượt trúng/trượt</p>}</div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm theo sản phẩm, cửa hàng hoặc series..."
          className="pl-9"
        />
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-sm text-muted-foreground">Đang tải lịch sử Chūsen...</div>
      ) : historyRows.length === 0 ? (
        <ChyusenHistoryEmptyState />
      ) : (
        <div className="ux u271">
          <div className="u271-hd">
            <h3>Dòng thời gian kết quả</h3>
            <p>Ngày công bố gần nhất xếp trước</p>
            <div className="u271-cs" role="radiogroup" aria-label="Lọc theo kết quả">
              <span className="u271-pl" aria-hidden="true" style={{ transform: `translateX(calc(${activeFilterIndex} * 100% + ${activeFilterIndex * 2}px))` }} />
              {OUTCOME_FILTERS.map((option, index) => (
                <button
                  key={option.value}
                  ref={(el) => { chipRefs.current[index] = el; }}
                  type="button"
                  role="radio"
                  aria-checked={index === activeFilterIndex}
                  tabIndex={index === activeFilterIndex ? 0 : -1}
                  className={`u271-ch${index === activeFilterIndex ? " is-on" : ""}`}
                  onClick={() => pickOutcomeFilter(index, false)}
                  onKeyDown={(event) => {
                    const d = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                    if (d) { event.preventDefault(); pickOutcomeFilter((index + d + OUTCOME_FILTERS.length) % OUTCOME_FILTERS.length, true); }
                  }}
                >
                  <span>{option.label}</span><i>{outcomeCount(option.value)}</i>
                </button>
              ))}
            </div>
          </div>
          <div className="u271-sc">
            {visibleRows.length === 0 ? (
              <p className="lx-tl-note">Chưa có lượt nào có kết quả</p>
            ) : (
              <div className="u271-tl">
                {visibleRows.map(({ entry, outcome }, rowIndex) => {
                  const registeredDate = formatChyusenResultDate(entry.createdAt) || formatChyusenResultDate(entry.applicationStart);
                  const deadlineDate = formatChyusenResultDate(entry.applicationEnd);
                  const resultDate = formatChyusenResultDate(entry.resultDate);
                  const metaLine = [
                    `${entry.series || "Pokemon"} · ${entry.productType}`,
                    registeredDate ? `Đăng ký ${registeredDate}` : null,
                    deadlineDate ? `Hạn ${deadlineDate}` : null,
                    entry.purchaseCreatedAt ? "Đã chuyển sang Mua Hàng" : null,
                  ].filter(Boolean).join(" · ");
                  return (
                    <div className="u271-en" key={entry.id}>
                      <div>
                        <div className="u271-in" style={{ "--c": OUTCOME_COLORS[outcome] } as CSSProperties}>
                          <span className={`u271-dt${rowIndex === 0 ? " is-new" : ""}`} />
                          <div className="u271-mt"><b>{displayChyusenShop(entry)}</b>{resultDate && <span>· {resultDate}</span>}<span className="u271-tg">{OUTCOME_LABELS[outcome]}</span>{rowIndex === 0 && <span className="u271-nw">Mới nhất</span>}</div>
                          <h4>{entry.title}</h4>
                          <p>{metaLine}</p>
                          {entry.purchaseCreatedAt && (
                            <div className="u271-act">
                              <button
                                type="button"
                                className="abtn warn"
                                disabled={undoPurchaseCreated.isPending}
                                onClick={() => setUndoPurchaseEntry(entry)}
                              >
                                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />Hoàn tác Đã mua hàng
                              </button>
                            </div>
                          )}
                          {outcome === "won" && !entry.purchaseCreatedAt && (
                            <div className="u271-act">
                              <button
                                type="button"
                                className="abtn primary"
                                disabled={purchaseDraft.isPending}
                                onClick={() => purchaseDraft.mutate({ id: entry.id })}
                              >
                                <Gift className="mr-1.5 h-3.5 w-3.5" />Thêm vào Mua Hàng
                              </button>
                              <button
                                type="button"
                                className="abtn mint"
                                disabled={markPurchaseCreated.isPending}
                                onClick={() => markPurchaseCreated.mutate({ id: entry.id })}
                              >
                                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />{markPurchaseCreated.isPending ? "Đang hoàn tất..." : "Đã mua hàng"}
                              </button>
                              <button
                                type="button"
                                className="abtn warn"
                                disabled={undoWon.isPending}
                                onClick={() => undoWon.mutate({ id: entry.id })}
                              >
                                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />Hoàn tác Đã trúng
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
      <AlertDialog open={undoPurchaseEntry !== null} onOpenChange={(open) => !open && setUndoPurchaseEntry(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hoàn tác xác nhận đã mua hàng?</AlertDialogTitle>
            <AlertDialogDescription>
              Chyusen <strong className="text-foreground">{undoPurchaseEntry?.title}</strong> sẽ bỏ đánh dấu “Đã chuyển sang Mua Hàng” và quay lại danh sách theo dõi (khôi phục khỏi Thùng rác nếu đang ở đó). Giao dịch mua đã tạo riêng ở trang Mua Hàng (nếu có) không bị thay đổi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={undoPurchaseCreated.isPending}>Hủy</AlertDialogCancel>
            <AlertDialogAction className="bg-amber-500 text-slate-950 hover:bg-amber-400" disabled={undoPurchaseCreated.isPending} onClick={() => undoPurchaseEntry && undoPurchaseCreated.mutate({ id: undoPurchaseEntry.id })}>
              {undoPurchaseCreated.isPending ? "Đang hoàn tác..." : "Hoàn tác Đã mua hàng"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
