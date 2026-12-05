import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { TrendingUp, TrendingDown, Minus, Package, ShoppingCart, Activity, PackageCheck, PackageOpen, Ticket, Clock3, ExternalLink, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import "../styles/lucian-thong-ke.css";
import { useTheme } from "@/contexts/ThemeContext";
import { RarityBadge } from "@/components/RarityBadge";
import { DashboardSkeleton } from "@/components/PageSkeletons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatYen } from "@shared/formatYen";

// Sample chart data - will be replaced with real data from API
const monthlyData = [
  { month: "T1", revenue: 0, profit: 0 },
  { month: "T2", revenue: 0, profit: 0 },
  { month: "T3", revenue: 0, profit: 0 },
  { month: "T4", revenue: 0, profit: 0 },
  { month: "T5", revenue: 0, profit: 0 },
  { month: "T6", revenue: 0, profit: 0 },
  { month: "T7", revenue: 0, profit: 0 },
  { month: "T8", revenue: 0, profit: 0 },
];

function MetricInfo({ label, inline, children }: { label: string; inline?: boolean; children: React.ReactNode }) {
  return <Popover><PopoverTrigger asChild><button type="button" aria-label={`Giải thích ${label}`} className={inline ? "rounded-full p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" : "absolute right-2.5 top-2.5 z-10 rounded-full p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"}><Info className={inline ? "h-3.5 w-3.5" : "h-5 w-5"} /></button></PopoverTrigger><PopoverContent side="top" align="end" className="w-72 border-border bg-popover p-3 text-popover-foreground"><p className="font-semibold">{label}</p><div className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted-foreground">{children}</div></PopoverContent></Popover>;
}

function MonthlyTrend({ trend, label }: { trend: { percent: number | null; direction: "up" | "down" | "flat" | "new" }; label: string }) {
  if (trend.direction === "new") return <p className="mt-1 flex items-center gap-1 text-xs font-medium text-blue-400"><TrendingUp className="h-3.5 w-3.5" />Mới trong tháng này</p>;
  const Icon = trend.direction === "up" ? TrendingUp : trend.direction === "down" ? TrendingDown : Minus;
  const tone = trend.direction === "up" ? "text-green-400" : trend.direction === "down" ? "text-red-400" : "text-muted-foreground";
  const prefix = trend.direction === "up" ? "+" : "";
  return <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${tone}`}><Icon className="h-3.5 w-3.5" />{prefix}{trend.percent ?? 0}% so với tháng trước <span className="sr-only">({label})</span></p>;
}

/* ---- Lucian #426 stats strip -------------------------------------------
   The demo's digit-odometer columns cannot carry the three money values:
   they keep the app's RGB gradient-text classes, and digit columns nested
   inside a background-clip:text span render invisible in Chrome (verified
   with a standalone test page). The strip keeps #426's shell, dividers and
   1.3s reveal timing, but the numbers count up as plain text inside the very
   same spans; hovering a cell re-runs its count, like the demo's re-roll. */
const StripRevealContext = createContext(false);

function CountUpText({ value, format, runId }: { value: number; format: (n: number) => string; runId: number }) {
  const revealed = useContext(StripRevealContext);
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (!revealed) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setDisplay(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 1300);
      const e = 1 - Math.pow(1 - k, 3);
      setDisplay(Math.round(value * e));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, revealed, runId]);
  return <>{format(display)}</>;
}

function DashStatCell({ label, ariaText, value, format, numberClassName, prefix, suffix, trend, info }: {
  label: string;
  ariaText: string;
  value: number;
  format: (n: number) => string;
  numberClassName?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  trend: React.ReactNode;
  info: React.ReactNode;
}) {
  const [runId, setRunId] = useState(0);
  const busyRef = useRef(0);
  const rerun = () => {
    const now = Date.now();
    if (now - busyRef.current < 900) return;
    busyRef.current = now;
    setRunId((x) => x + 1);
  };
  return (
    <li className="u426-c" aria-label={ariaText} onPointerEnter={rerun}>
      <span className="u426-n" aria-hidden="true">
        {prefix}
        <span className={numberClassName}>
          <CountUpText value={value} format={format} runId={runId} />
        </span>
        {suffix}
      </span>
      <span className="lx-cell-label">
        <small>{label}</small>
        {info}
      </span>
      {trend}
    </li>
  );
}

function StatsStrip({ children }: { children: React.ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !("IntersectionObserver" in window)) { setRevealed(true); return; }
    const io = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) { setRevealed(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(root);
    return () => io.disconnect();
  }, []);
  return (
    <StripRevealContext.Provider value={revealed}>
      <div ref={rootRef} className="ux u426">
        <ul className="u426-cd">{children}</ul>
      </div>
    </StripRevealContext.Provider>
  );
}

/* ---- Lucian #047 revenue trend ------------------------------------------
   Segmented control over the last four months of the real chartData. The
   line and area always draw the full six-month revenue series; picking a
   month tweens the big number and moves the dot to that month's point, and
   the chip compares that month with the previous one. */
type TrendPoint = { month: string; revenue: number; profit: number };

function monthNumber(month: string) {
  const m = /^T(\d{1,2})\//.exec(month);
  return m ? Number(m[1]) : null;
}

function smoothPath(p: readonly (readonly [number, number])[]) {
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)},${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)},${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`;
  }
  return d;
}

function LucianTrend047({ chartData }: { chartData: TrendPoint[] }) {
  const gradientId = useId().replace(/:/g, "");
  const segRef = useRef<HTMLDivElement>(null);
  const optRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const options = chartData.slice(-4);
  const baseIndex = chartData.length - options.length;
  const [selected, setSelected] = useState(options.length - 1);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [dir, setDir] = useState(0);
  const [knob, setKnob] = useState<{ l: number; r: number } | null>(null);
  const maxRevenue = Math.max(...chartData.map((d) => d.revenue), 1);
  const points = chartData.map((d, i) => {
    const x = chartData.length > 1 ? (i * 350) / (chartData.length - 1) : 175;
    const y = 140 - Math.max(0.05, Math.min(0.98, d.revenue / maxRevenue)) * 120;
    return [x, y] as const;
  });
  const targetIndex = baseIndex + selected;
  const target = chartData[targetIndex];
  const [shown, setShown] = useState(() => ({ v: target?.revenue ?? 0, x: points[targetIndex]?.[0] ?? 0, y: points[targetIndex]?.[1] ?? 0 }));
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const rafRef = useRef(0);

  useEffect(() => {
    const t = chartData[targetIndex];
    if (!t) return;
    const to = { v: t.revenue, x: points[targetIndex][0], y: points[targetIndex][1] };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(to); return; }
    const from = { ...shownRef.current };
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 750);
      const e = 1 - Math.pow(1 - k, 4);
      setShown({ v: from.v + (to.v - from.v) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      if (k < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetIndex, chartData]);

  const place = (idx: number) => {
    const seg = segRef.current;
    const opt = optRefs.current[idx];
    if (!seg || !opt) return;
    setKnob({ l: opt.offsetLeft, r: seg.clientWidth - opt.offsetLeft - opt.offsetWidth });
  };
  useLayoutEffect(() => { place(selected); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);
  useEffect(() => {
    const onResize = () => place(selectedRef.current);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!target) return null;
  const select = (i: number, focus = false) => {
    if (i === selected) return;
    setDir(i > selected ? 1 : -1);
    setSelected(i);
    if (focus) optRefs.current[i]?.focus();
  };
  const prev = chartData[targetIndex - 1];
  const pct = prev && prev.revenue > 0 ? ((target.revenue - prev.revenue) / prev.revenue) * 100 : null;
  const lineD = points.length > 1 ? smoothPath(points) : "";
  const areaD = lineD ? `${lineD}L350,150L0,150Z` : "";
  const targetMonth = monthNumber(target.month);

  return (
    <div className="ux u047">
      <div ref={segRef} className={`u047-seg${dir > 0 ? " go-r" : dir < 0 ? " go-l" : ""}`} role="radiogroup" aria-label="Chọn tháng">
        <span className="u047-knob" aria-hidden="true" style={knob ? ({ "--l": `${knob.l}px`, "--r": `${knob.r}px` } as CSSProperties) : undefined} />
        {options.map((d, i) => (
          <button
            key={d.month}
            ref={(el) => { optRefs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={i === selected}
            tabIndex={i === selected ? 0 : -1}
            className="u047-opt"
            onClick={() => select(i)}
            onKeyDown={(e) => {
              const dd = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
              if (dd) { e.preventDefault(); select((i + dd + options.length) % options.length, true); }
            }}
          >
            {monthNumber(d.month) ? `Tháng ${monthNumber(d.month)}` : d.month}
          </button>
        ))}
      </div>
      <div className="u047-lab">Doanh thu tháng {targetMonth ?? target.month}</div>
      <div className="u047-row" aria-live="polite">
        <span className="u047-num">{formatYen(Math.round(shown.v))}</span>
        {pct !== null && (
          <span className={`u047-chg${pct < 0 ? " down" : ""}`} aria-label={`${pct < 0 ? "Giảm" : "Tăng"} ${Math.abs(pct).toFixed(1)}% so với tháng trước`}>
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5L6 4l3.5 3.5" /></svg>
            <span>{Math.abs(pct).toFixed(1)}%</span>
          </span>
        )}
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
          {areaD && <path className="u047-area" d={areaD} fill={`url(#${gradientId})`} />}
          {lineD && <path className="u047-line" d={lineD} />}
          <circle className="u047-halo" r="9" cx={shown.x} cy={shown.y} />
          <circle className="u047-dot" r="5.5" cx={shown.x} cy={shown.y} />
        </svg>
      </div>
    </div>
  );
}

/* ---- Lucian #097 capital donut ------------------------------------------
   Segments are the real capitalByType shares; toggling a legend item
   re-splits the ring across the types still enabled, as in the demo. */
const DONUT_SEGMENTS = [
  { key: "box", label: "Box", color: "#3D8BFF" },
  { key: "card", label: "Card", color: "#7B61FF" },
  { key: "pack", label: "Pack", color: "#22C3A6" },
  { key: "junk_pack", label: "Pack Rác", color: "#FFB547" },
] as const;

function LucianDonut097({ capitalByType, totalCapital, currentValue }: {
  capitalByType: { card: number; box: number; pack: number; junk_pack: number };
  totalCapital: number;
  currentValue: number;
}) {
  const values = DONUT_SEGMENTS.map((s) => capitalByType[s.key] ?? 0);
  const [on, setOn] = useState<boolean[]>(DONUT_SEGMENTS.map(() => true));
  const [active, setActive] = useState(-1);
  const [fr, setFr] = useState<number[]>(DONUT_SEGMENTS.map(() => 0));
  const frRef = useRef<number[]>(DONUT_SEGMENTS.map(() => 0));
  const [shownTotal, setShownTotal] = useState(0);
  const shownTotalRef = useRef(0);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const firstMount = useRef(true);
  const enabledTotal = values.reduce((sum, v, i) => sum + (on[i] ? v : 0), 0);
  const onCount = on.filter(Boolean).length;

  useEffect(() => {
    const targets = values.map((v, i) => (on[i] && enabledTotal > 0 ? v / enabledTotal : 0));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { frRef.current = targets; setFr(targets); return; }
    const from = [...frRef.current];
    const stagger = firstMount.current;
    firstMount.current = false;
    const dur = stagger ? 1100 : 600;
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const next = from.map((v, i) => {
        const kk = stagger ? Math.max(0, Math.min(1, (k - i * 0.1) / 0.6)) : k;
        const e = kk < 0.5 ? 4 * kk * kk * kk : 1 - Math.pow(-2 * kk + 2, 3) / 2;
        return v + (targets[i] - v) * e;
      });
      frRef.current = next;
      setFr(next);
      if (k < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, totalCapital]);

  useEffect(() => {
    if (active >= 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { shownTotalRef.current = enabledTotal; setShownTotal(enabledTotal); return; }
    const from = shownTotalRef.current;
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const k = Math.min(1, (now - t0) / 600);
      const e = 1 - Math.pow(1 - k, 3);
      const v = from + (enabledTotal - from) * e;
      shownTotalRef.current = v;
      setShownTotal(v);
      if (k < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [enabledTotal, active]);

  const toggle = (i: number) => {
    if (on[i] && onCount === 1) {
      itemRefs.current[i]?.animate([{ transform: "translateX(0)" }, { transform: "translateX(-5px)" }, { transform: "translateX(4px)" }, { transform: "none" }], { duration: 300 });
      return;
    }
    const next = !on[i];
    setOn((prev) => prev.map((v, k) => (k === i ? !v : v)));
    setActive(next ? i : -1);
  };

  const C = 2 * Math.PI * 80;
  const GAP = 3;
  let acc = 0;
  const segGeom = fr.map((f) => {
    const len = f * C;
    const g = { len, offset: -acc - GAP / 2, mid: (acc + len / 2) / C * Math.PI * 2 };
    acc += len;
    return g;
  });
  const activeValid = active >= 0 && on[active];

  return (
    <div className={`ux u097${activeValid ? " has" : ""}`}>
      <div className="u097-h"><small>Vốn theo loại sản phẩm</small><b>Cơ cấu vốn trong kho</b></div>
      <div className="u097-dn" onPointerLeave={() => setActive(-1)}>
        <svg viewBox="0 0 216 216" aria-hidden="true">
          <circle className="u097-trk" cx="108" cy="108" r="80" />
          {DONUT_SEGMENTS.map((s, i) => (
            <circle
              key={s.key}
              className={`u097-sg${i === active && on[i] ? " on" : ""}`}
              cx="108" cy="108" r="80"
              style={{ stroke: s.color, transform: i === active && on[i] ? `translate(${(Math.cos(segGeom[i].mid) * 7).toFixed(2)}px, ${(Math.sin(segGeom[i].mid) * 7).toFixed(2)}px)` : undefined }}
              strokeDasharray={`${Math.max(0, segGeom[i].len - GAP).toFixed(2)} ${C.toFixed(2)}`}
              strokeDashoffset={segGeom[i].offset.toFixed(2)}
              onPointerEnter={() => setActive(i)}
              onClick={() => toggle(i)}
            />
          ))}
        </svg>
        <div className="u097-c sw" aria-live="polite" key={`${active}|${on.map(Number).join("")}`}>
          <small>{activeValid ? DONUT_SEGMENTS[active].label : onCount === DONUT_SEGMENTS.length ? "Tổng vốn" : `Đã chọn ${onCount} loại`}</small>
          <b>{activeValid ? formatYen(values[active]) : formatYen(Math.round(shownTotal))}</b>
          <span>{activeValid ? `${enabledTotal > 0 ? Math.round((values[active] / enabledTotal) * 100) : 0}% tổng vốn` : onCount === DONUT_SEGMENTS.length ? `Giá trị hiện tại ${formatYen(currentValue)}` : `trên tổng ${formatYen(totalCapital)}`}</span>
        </div>
      </div>
      <div
        className="u097-lg"
        role="group"
        aria-label="Loại sản phẩm"
        onPointerLeave={() => { if (!itemRefs.current.some((el) => el === document.activeElement)) setActive(-1); }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setActive(-1); }}
      >
        {DONUT_SEGMENTS.map((s, i) => (
          <button
            key={s.key}
            ref={(el) => { itemRefs.current[i] = el; }}
            type="button"
            className={`u097-it${i === active ? " on" : ""}`}
            style={{ "--c": s.color } as CSSProperties}
            aria-pressed={on[i]}
            aria-label={`${s.label} ${formatYen(values[i])}, ${on[i] ? "đang tính" : "đã loại"}`}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onClick={() => toggle(i)}
          >
            <i aria-hidden="true" /><span>{s.label}</span><small>{formatYen(values[i])}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data: stats } = trpc.dashboard.stats.useQuery();
  const [, setLocation] = useLocation();

  const totalCapital = stats?.totalCapital ?? 0;
  const currentValue = stats?.currentValue ?? 0;
  const totalProfit = stats?.totalProfit ?? 0;
  const profitPrefix = totalProfit > 0 ? "+ " : totalProfit < 0 ? "- " : "";
  const profitSuffix = " ¥";
  const profitPrefixTone = totalProfit > 0 ? "text-green-400" : totalProfit < 0 ? "text-red-400" : "text-muted-foreground";
  const profitAmount = Math.abs(totalProfit);
  const capitalByType = stats?.capitalByType ?? { card: 0, box: 0, pack: 0, junk_pack: 0 };
  const currentValueByType = stats?.currentValueByType ?? { card: 0, box: 0, pack: 0, junk_pack: 0 };
  const profitByType = stats?.profitByType ?? { card: 0, box: 0, pack: 0, junk_pack: 0 };
  const monthlyTrends = stats?.monthlyTrends ?? {
    capital: { percent: 0, direction: "flat" as const }, currentValue: { percent: 0, direction: "flat" as const }, profit: { percent: 0, direction: "flat" as const }, inStock: { percent: 0, direction: "flat" as const }, sold: { percent: 0, direction: "flat" as const },
  };
  const totalInStock = stats?.totalInStock ?? 0;
  const inStockCards = stats?.inStockCards ?? 0;
  const inStockBoxes = stats?.inStockBoxes ?? 0;
  const inStockPacks = stats?.inStockPacks ?? 0;
  const inStockJunkPacks = stats?.inStockJunkPacks ?? 0;
  const totalSold = stats?.totalSold ?? 0;
  const soldCards = stats?.soldCards ?? 0;
  const soldBoxes = stats?.soldBoxes ?? 0;
  const soldPacks = stats?.soldPacks ?? 0;
  const soldJunkPacks = stats?.soldJunkPacks ?? 0;
  const recentActivities = stats?.recentActivities ?? [];
  const chartData = stats?.chartData ?? monthlyData;
  const { theme } = useTheme();
  const chartDark = theme === "dark";
  const chartGridStroke = chartDark ? "rgba(255,255,255,0.05)" : "rgba(15,35,70,0.08)";
  const chartAxisStroke = chartDark ? "rgba(255,255,255,0.3)" : "rgba(15,35,70,0.45)";
  const chartTooltipStyle = {
    backgroundColor: chartDark ? "#1a1a3e" : "#FFFFFF",
    border: chartDark ? "1px solid rgba(255,255,255,0.1)" : "1px solid rgba(15,35,70,0.12)",
    borderRadius: "8px",
    color: chartDark ? "#E8EEF9" : "#10233B",
  } as const;
  const chartLabelStyle = { color: chartDark ? "#fff" : "#10233B" } as const;
  const cardRarityStats = stats?.cardRarityStats ?? [];
  const chyusen = stats?.chyusen ?? { open: 0, expiring: 0, deadlineToday: false, deadlineTomorrow: false, waitingResult: 0, won: 0, lost: 0 };
  const chyusenNearestDeadline = stats?.chyusenNearestDeadline ?? null;
  const chyusenRegisterNow = stats?.chyusenRegisterNow ?? null;
  const chyusenReminders = stats?.chyusenReminders ?? [];

  if (!stats) return <DashboardSkeleton />;

  return (
    <div className="lx-thong-ke space-y-6">
      <div>
      <h1 className="page-title-rgb text-2xl font-bold text-foreground">TCG Manager</h1>
        <p className="text-muted-foreground text-sm mt-1">Tổng quan tình hình kinh doanh của bạn</p>
      </div>

      {/* Summary: Lucian #426 strip for the money metrics */}
      <StatsStrip>
        <DashStatCell
          label="Tổng vốn"
          ariaText={`${formatYen(totalCapital)} Tổng vốn`}
          value={totalCapital}
          format={(n) => formatYen(n)}
          numberClassName="rgb-dashboard-value"
          trend={<MonthlyTrend trend={monthlyTrends.capital} label="Tổng vốn" />}
          info={<MetricInfo label="Tổng vốn" inline><p>Giá mua × số lượng còn trong kho.</p><p>Card {formatYen(capitalByType.card)} + Box {formatYen(capitalByType.box)} + Pack {formatYen(capitalByType.pack)} + <span className="font-semibold text-amber-200">Pack Rác {formatYen(capitalByType.junk_pack)}</span>.</p><p className="font-medium text-foreground">= {formatYen(totalCapital)}</p></MetricInfo>}
        />
        <DashStatCell
          label="Giá trị hiện tại"
          ariaText={`${formatYen(currentValue)} Giá trị hiện tại`}
          value={currentValue}
          format={(n) => formatYen(n)}
          numberClassName="rgb-dashboard-value"
          trend={<MonthlyTrend trend={monthlyTrends.currentValue} label="Giá trị hiện tại" />}
          info={<MetricInfo label="Giá trị hiện tại" inline><p>Giá thị trường × số lượng còn trong kho; nếu chưa có giá thị trường, hệ thống dùng giá mua.</p><p>Card {formatYen(currentValueByType.card)} + Box {formatYen(currentValueByType.box)} + Pack {formatYen(currentValueByType.pack)} + <span className="font-semibold text-amber-200">Pack Rác {formatYen(currentValueByType.junk_pack)}</span>.</p><p className="font-medium text-foreground">= {formatYen(currentValue)}</p></MetricInfo>}
        />
        <DashStatCell
          label="Lợi nhuận"
          ariaText={`${formatYen(totalProfit)} Lợi nhuận`}
          value={profitAmount}
          format={(n) => n.toLocaleString()}
          numberClassName={totalProfit < 0 ? "profit-negative-amount" : "rgb-profit-amount"}
          prefix={<span className={profitPrefixTone}>{profitPrefix}</span>}
          suffix={<span className={profitPrefixTone}>{profitSuffix}</span>}
          trend={<MonthlyTrend trend={monthlyTrends.profit} label="Lợi nhuận tháng này" />}
          info={<MetricInfo label="Lợi nhuận" inline><p>Tổng lợi nhuận của các giao dịch đã bán: doanh thu − giá vốn.</p><p>Card {formatYen(profitByType.card)} + Box {formatYen(profitByType.box)} + Pack {formatYen(profitByType.pack)} + <span className="font-semibold text-amber-200">Pack Rác {formatYen(profitByType.junk_pack)}</span>.</p><p className="font-medium text-foreground">= {formatYen(totalProfit)}</p></MetricInfo>}
        />
      </StatsStrip>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 [&>div]:relative">
        <Card className="bg-card neon-card">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2"><p className="text-sm text-muted-foreground">Tổng sản phẩm trong kho</p><MetricInfo label="Tổng sản phẩm trong kho"><p>Tổng số lượng sản phẩm có trạng thái Trong kho.</p><p>Card {inStockCards} + Box {inStockBoxes} + Pack {inStockPacks} + Pack Rác {inStockJunkPacks}.</p><p className="font-medium text-foreground">= {totalInStock} sản phẩm</p></MetricInfo></div>
                <p className="mt-1 text-2xl font-bold"><span className="rgb-dashboard-value">{totalInStock}</span></p>
                <MonthlyTrend trend={monthlyTrends.inStock} label="Sản phẩm trong kho" />
                <p className="text-xs text-muted-foreground mt-0.5">
                  Card: {inStockCards} | Box: {inStockBoxes} | Pack: {inStockPacks} | <span className="font-semibold text-amber-200">Pack Rác: {inStockJunkPacks}</span>
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
                <Package className="h-5 w-5 text-purple-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-400/30 bg-card neon-card">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2"><p className="text-sm text-muted-foreground">Pack Rác hiện có</p><MetricInfo label="Pack Rác hiện có"><p>Tổng số lượng Pack Rác đang có trạng thái Trong kho.</p><p>Pack Rác được quản lý riêng và không được gộp với Pack thông thường.</p><p className="font-medium text-amber-200">= {inStockJunkPacks} Pack Rác</p></MetricInfo></div>
                <p className="mt-1 text-2xl font-bold text-amber-300">{inStockJunkPacks}</p>
                <p className="mt-1 text-xs font-medium text-amber-200/85">Đang trong kho</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-amber-500/15 flex items-center justify-center">
                <PackageOpen className="h-5 w-5 text-amber-300" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card neon-card">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2"><p className="text-sm text-muted-foreground">Tổng sản phẩm đã bán</p><MetricInfo label="Tổng sản phẩm đã bán"><p>Tổng số lượng trong các giao dịch Bán Hàng đã lưu.</p><p>Card {soldCards} + Box {soldBoxes} + Pack {soldPacks} + Pack Rác {soldJunkPacks}.</p><p className="font-medium text-foreground">= {totalSold} sản phẩm</p></MetricInfo></div>
                <p className="mt-1 text-2xl font-bold"><span className="dashboard-sold-value">{totalSold}</span></p>
                <MonthlyTrend trend={monthlyTrends.sold} label="Sản phẩm bán tháng này" />
                <p className="text-xs text-muted-foreground mt-0.5">
                  Card: {soldCards} | Box: {soldBoxes} | Pack: {soldPacks} | <span className="font-semibold text-amber-200">Pack Rác: {soldJunkPacks}</span>
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-orange-500/10 flex items-center justify-center">
                <PackageCheck className="h-5 w-5 text-orange-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-red-100 bg-card neon-card">
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
          <div><CardTitle className="flex items-center gap-2 text-base font-semibold"><Ticket className="h-4 w-4 text-red-600" />抽選</CardTitle><p className="mt-1 text-sm text-muted-foreground">Tóm tắt chương trình Lottery / Chūsen của bạn.</p></div>
          <Button variant="outline" size="sm" onClick={() => setLocation("/chyusen")}>Quản lý Chyusen</Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[{ label: "Chờ kết quả", value: chyusen.waitingResult, color: "text-green-400", surface: "border-border bg-background", filter: "dashboard_waiting" }, { label: "Sắp hết hạn", value: chyusen.expiring, color: "text-yellow-400", surface: "border-border bg-background", filter: "dashboard_expiring", isExpiring: true }, { label: "Đã trúng", value: chyusen.won, color: "text-red-500", surface: "border-border bg-background", filter: "dashboard_won" }, { label: "Đã trượt", value: chyusen.lost, color: "text-white", surface: "border-border bg-background", filter: "dashboard_lost" }].map((item) => {
              return <div key={item.label} className={`rounded-lg border px-3 py-3 transition duration-200 ${item.surface}`}><button type="button" onClick={() => setLocation(`/chyusen?filter=${item.filter}`)} className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background" aria-label={`Xem ${item.label}`}><p className="text-xs text-muted-foreground">{item.label}</p><p className={`mt-1 text-xl font-bold ${item.color}`}>{item.value}</p>{item.isExpiring && chyusen.deadlineToday && <p className="mt-1 text-xs font-semibold text-red-600">Hôm nay là hạn cuối</p>}{item.isExpiring && chyusen.deadlineTomorrow && <p className="mt-1 text-xs font-semibold text-amber-700">Còn 1 ngày</p>}{item.isExpiring && chyusenNearestDeadline && <p className="mt-2 truncate text-[11px] font-medium text-muted-foreground" title={chyusenNearestDeadline.title}>Gần nhất: {chyusenNearestDeadline.title}</p>}</button>{item.isExpiring && chyusenRegisterNow?.sourceUrl && <Button asChild size="sm" className="mt-3 h-8 w-full bg-red-600 text-xs text-white hover:bg-red-700"><a href={chyusenRegisterNow.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Đăng ký ngay: ${chyusenRegisterNow.title}`}><ExternalLink className="mr-1.5 h-3.5 w-3.5" />Đăng ký ngay</a></Button>}</div>;
            })}
          </div>
          {chyusenReminders.length > 0 && <div className="space-y-2"><p className="text-sm font-medium">Chyusen sắp hết hạn</p>{chyusenReminders.map((entry: any) => <div key={entry.id} className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-semibold text-amber-950">{entry.title}</p><p className="mt-0.5 flex items-center gap-1 text-xs text-amber-800"><Clock3 className="h-3.5 w-3.5" />{entry.remainingTime || "Sắp hết hạn"} · {entry.shop || "Khác"}</p></div>{entry.sourceUrl && <Button asChild variant="outline" size="sm" className="border-amber-300 bg-white"><a href={entry.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink className="mr-1.5 h-3.5 w-3.5" />Đăng ký</a></Button>}</div>)}</div>}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <div className="lx-section-label">Cơ cấu vốn trong kho</div>
          <LucianDonut097 capitalByType={capitalByType} totalCapital={totalCapital} currentValue={currentValue} />
        </div>

      <Card className="bg-card neon-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">Card trong kho theo độ hiếm</CardTitle>
          <p className="text-sm text-muted-foreground">Tổng số lượng Card đang còn trong kho, theo thứ tự độ hiếm.</p>
        </CardHeader>
        <CardContent>
          {cardRarityStats.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">Chưa có Card trong kho để thống kê độ hiếm.</p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {cardRarityStats.map((item: { rarity: string; quantity: number }) => (
                <div key={item.rarity} className="flex min-w-[108px] items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 shadow-sm">
                  <RarityBadge rarity={item.rarity} />
                  <span className="text-sm font-bold text-foreground">{item.quantity}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <div className="lx-section-label">Xu hướng doanh thu</div>
          <LucianTrend047 chartData={chartData} />
        </div>

        <Card className="bg-card neon-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Lợi nhuận theo tháng</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                  <XAxis dataKey="month" stroke={chartAxisStroke} fontSize={12} />
                  <YAxis stroke={chartAxisStroke} fontSize={12} />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    labelStyle={chartLabelStyle}
                  />
                  <Bar dataKey="profit" fill={chartDark ? "#4ade80" : "#22c55e"} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activities */}
      <Card className="bg-card neon-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Hoạt động gần đây
          </CardTitle>
        </CardHeader>
        <CardContent>
          {recentActivities.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Package className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm">Chưa có hoạt động nào</p>
              <p className="text-xs mt-1">Bắt đầu bằng cách thêm sản phẩm hoặc tạo giao dịch mua</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentActivities.map((activity: any, i: number) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-secondary/30">
                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Activity className="h-4 w-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{activity.description}</p>
                    <p className="text-xs text-muted-foreground">{new Date(activity.createdAt).toLocaleString('vi-VN')}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
