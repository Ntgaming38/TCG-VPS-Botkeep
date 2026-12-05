import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { formatSignedYen, formatYen, readCurrencySymbolPosition } from "@shared/formatYen";
import { ProductTypeBadge } from "@/components/ProductTypeBadge";
import { useEffect, useRef } from "react";
import "../styles/lucian-bao-cao.css";

type ReportMonth = { short: string; full: string; value: number };

function toReportMonth(item: { month: string; profit: number }): ReportMonth {
  const m = /^T(\d{1,2})\/(\d{4})$/.exec(item.month);
  if (m) return { short: String(Number(m[1])), full: `Tháng ${Number(m[1])}/${m[2]}`, value: item.profit };
  return { short: item.month, full: item.month, value: item.profit };
}

/* ---- Lucian #095 monthly profit bars ------------------------------------
   The demo script runs inside useEffect against the rendered skeleton, as
   with the other Lucian ports; every listener is registered with an
   AbortController signal so the cleanup removes them all. The two datasets
   are the real monthlyData: the last 6 months and the last 12 months. The
   6T header delta compares with the previous 6 months (present in the same
   payload); the 12T view has no earlier period in the payload, so it shows
   no delta rather than an invented one. Loss-making months clamp to a zero
   bar height — the signed value stays in the tooltip and aria-label. */
function LucianBar095({ monthlyData }: { monthlyData: { month: string; profit: number }[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const setRef = useRef(0);
  const all = monthlyData.map(toReportMonth);
  const sum = (arr: ReportMonth[]) => arr.reduce((a, b) => a + b.value, 0);
  const last6 = all.slice(-6);
  const prev6 = all.slice(-12, -6);
  const delta6 = prev6.length > 0 && sum(prev6) !== 0 ? (sum(last6) - sum(prev6)) / Math.abs(sum(prev6)) : null;
  const datasets: { t: string; months: ReportMonth[]; d: number | null }[] = [
    { t: "6 tháng gần nhất", months: last6, d: delta6 },
    { t: "12 tháng gần nhất", months: all.slice(-12), d: null },
  ];
  const dataRef = useRef(datasets);
  dataRef.current = datasets;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const rootEl: HTMLDivElement = root;
    const D = dataRef.current;
    const lab = root.querySelector<HTMLElement>(".u095-lab")!;
    const big = root.querySelector<HTMLElement>(".u095-v b")!;
    const dl = root.querySelector<HTMLElement>(".u095-dl")!;
    const seg = root.querySelector<HTMLElement>(".u095-seg")!;
    const segBtns = Array.from(root.querySelectorAll<HTMLButtonElement>(".u095-seg button"));
    const bars = root.querySelector<HTMLElement>(".u095-bars")!;
    const avg = root.querySelector<HTMLElement>(".u095-avg")!;
    const tip = root.querySelector<HTMLElement>(".u095-tip")!;
    const ch = root.querySelector<HTMLElement>(".u095-ch")!;
    const B = Array.from(root.querySelectorAll<HTMLButtonElement>(".u095-b"));
    const G = Array.from(root.querySelectorAll<HTMLElement>(".u095-gl"));
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ac = new AbortController();
    const { signal } = ac;
    let act = -1;
    let pin = -1;
    let shown = 0;
    let tw = 0;

    const fmt = (v: number) => formatYen(v);
    const axis = (v: number) => {
      if (!v) return "0";
      const k = `${Math.round(v / 1000)}K`;
      return readCurrencySymbolPosition(window.localStorage) === "prefix" ? `¥${k}` : `${k} ¥`;
    };
    function nice(m: number) {
      const p = Math.pow(10, Math.floor(Math.log10(m / 3)));
      const s = [1, 2, 2.5, 5, 10].map((k) => k * p).filter((k) => k * 3 >= m)[0];
      return s * 3;
    }
    function roll(to: number) {
      cancelAnimationFrame(tw);
      const from = shown;
      const t0 = performance.now();
      const dur = rm ? 1 : 420;
      const f = (n: number) => {
        if (!rootEl.isConnected) return;
        const k = Math.min(1, (n - t0) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        shown = from + (to - from) * e;
        big.textContent = fmt(shown);
        if (k < 1) tw = requestAnimationFrame(f);
      };
      tw = requestAnimationFrame(f);
    }
    function pct(a: number, b: number) {
      const r = (a - b) / b;
      return (r >= 0 ? "+" : "−") + Math.abs(Math.round(r * 100)) + "%";
    }
    function header() {
      const d = D[setRef.current];
      const idx = act >= 0 ? act : pin;
      if (idx >= 0) {
        lab.textContent = d.months[idx].full;
        roll(d.months[idx].value);
        dl.textContent = idx && d.months[idx - 1].value !== 0 ? pct(d.months[idx].value, d.months[idx - 1].value) : "";
        dl.classList.toggle("dn", idx > 0 && d.months[idx].value < d.months[idx - 1].value);
      } else {
        lab.textContent = d.t;
        roll(sum(d.months));
        dl.textContent = d.d === null ? "" : (d.d >= 0 ? "+" : "−") + Math.abs(Math.round(d.d * 100)) + "%";
        dl.classList.toggle("dn", (d.d ?? 0) < 0);
      }
    }
    function draw(k: number, first: boolean) {
      setRef.current = k;
      act = -1;
      pin = -1;
      const d = D[k];
      const n = d.months.length;
      const maxV = Math.max(...d.months.map((m) => m.value), 0);
      const max = maxV > 0 ? nice(maxV) : 1;
      const mean = n ? d.months.reduce((a, b) => a + b.value, 0) / n : 0;
      segBtns.forEach((s, j) => s.setAttribute("aria-pressed", String(j === k)));
      seg.style.setProperty("--k", String(k));
      B.forEach((b, j) => {
        const isOn = j < n;
        b.classList.toggle("off", !isOn);
        b.classList.remove("on", "pin");
        b.classList.toggle("last", j === n - 1);
        b.style.setProperty("--d", String(j));
        b.style.setProperty("--pad", n > 8 ? "2.5px" : "5px");
        if (isOn) {
          b.querySelector("em")!.textContent = d.months[j].short;
          b.setAttribute("aria-label", `${d.months[j].full} ${fmt(d.months[j].value)}`);
          b.style.setProperty("--h", first ? "0" : String(Math.max(0, d.months[j].value / max).toFixed(3)));
        } else {
          b.style.setProperty("--h", "0");
        }
        b.tabIndex = isOn && j === n - 1 ? 0 : -1;
      });
      if (first) {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          B.forEach((b, j) => { if (j < n) b.style.setProperty("--h", String(Math.max(0, d.months[j].value / max).toFixed(3))); });
        }));
      }
      G.forEach((g, j) => {
        const span = g.querySelector("span")!;
        span.textContent = axis((max * j) / 3);
        span.style.opacity = Math.abs(j / 3 - mean / max) < 0.07 ? "0" : "1";
      });
      avg.style.setProperty("--a", String(Math.max(0, Math.min(1, mean / max)).toFixed(3)));
      avg.querySelector("span")!.textContent = "TB";
      rootEl.classList.remove("has");
      header();
    }
    function show(j: number) {
      act = j;
      B.forEach((b, k) => b.classList.toggle("on", k === j || (j < 0 && k === pin)));
      const idx = j >= 0 ? j : pin;
      rootEl.classList.toggle("has", idx >= 0);
      if (idx >= 0) {
        const d = D[setRef.current];
        const b = B[idx];
        tip.querySelector("span")!.textContent = fmt(d.months[idx].value);
        const sm = tip.querySelector("small")!;
        sm.textContent = idx && d.months[idx - 1].value !== 0 ? pct(d.months[idx].value, d.months[idx - 1].value) : "";
        sm.classList.toggle("dn", idx > 0 && d.months[idx].value < d.months[idx - 1].value);
        const cw = ch.clientWidth;
        const tw2 = tip.offsetWidth;
        const cx = b.offsetLeft + b.offsetWidth / 2;
        const hh = parseFloat(b.style.getPropertyValue("--h")) * (ch.clientHeight - 26);
        tip.style.setProperty("--tx", Math.max(0, Math.min(cw - tw2, cx - tw2 / 2)).toFixed(1) + "px");
        tip.style.setProperty("--ty", Math.max(-6, ch.clientHeight - 26 - hh - 36).toFixed(1) + "px");
      }
      header();
    }
    function idxAt(x: number) {
      const n = D[setRef.current].months.length;
      let best = 0;
      for (let j = 0; j < n; j++) {
        const r = B[j].getBoundingClientRect();
        if (x >= r.left) best = j;
      }
      return best;
    }
    bars.addEventListener("pointermove", (e) => show(idxAt(e.clientX)), { signal });
    bars.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { bars.setPointerCapture(e.pointerId); show(idxAt(e.clientX)); } }, { signal });
    bars.addEventListener("pointerleave", () => show(-1), { signal });
    bars.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest(".u095-b");
      if (!b) return;
      const j = B.indexOf(b as HTMLButtonElement);
      pin = pin === j ? -1 : j;
      B.forEach((x, k) => x.classList.toggle("pin", k === pin));
      show(j);
    }, { signal });
    bars.addEventListener("keydown", (e) => {
      const n = D[setRef.current].months.length;
      const j = B.indexOf(document.activeElement as HTMLButtonElement);
      const to = e.key === "ArrowRight" ? j + 1 : e.key === "ArrowLeft" ? j - 1 : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
      if (to === null) return;
      e.preventDefault();
      const t = Math.max(0, Math.min(n - 1, to));
      B.forEach((b, k) => { b.tabIndex = k === t ? 0 : -1; });
      B[t].focus();
      show(t);
    }, { signal });
    bars.addEventListener("focusin", (e) => { const j = B.indexOf(e.target as HTMLButtonElement); if (j >= 0) show(j); }, { signal });
    bars.addEventListener("focusout", (e) => { if (!bars.contains(e.relatedTarget as Node)) show(-1); }, { signal });
    segBtns.forEach((s, k) => s.addEventListener("click", () => { if (k !== setRef.current) draw(k, false); }, { signal }));
    draw(setRef.current, !rm);
    return () => { ac.abort(); cancelAnimationFrame(tw); };
  }, [monthlyData]);

  return (
    <div ref={rootRef} className="ux u095">
      <div className="u095-h">
        <div>
          <div className="u095-top"><small className="u095-lab">{datasets[0].t}</small><span className="u095-dl"></span></div>
          <div className="u095-v"><b>{formatYen(0)}</b></div>
        </div>
        <div className="u095-seg" role="group" aria-label="Khoảng thời gian"><button type="button" aria-pressed="true">6T</button><button type="button" aria-pressed="false">12T</button></div>
      </div>
      <div className="u095-ch">
        <div className="u095-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((k) => (
            <div key={k} className="u095-gl" style={{ bottom: `${(k / 3) * 100}%` }}><span></span></div>
          ))}
        </div>
        <div className="u095-bars" role="group" aria-label="Cột lợi nhuận theo tháng">
          {Array.from({ length: 12 }, (_, j) => (
            <button key={j} type="button" className="u095-b off" tabIndex={-1}><i></i><em></em></button>
          ))}
        </div>
        <div className="u095-avg" aria-hidden="true"><span></span></div>
        <div className="u095-tip" aria-hidden="true"><span></span><small></small></div>
      </div>
    </div>
  );
}

export default function Reports() {
  const { data: report } = trpc.reports.overview.useQuery();

  const totalBought = report?.totalBought ?? 0;
  const totalSold = report?.totalSold ?? 0;
  const totalProfit = report?.totalProfit ?? 0;
  const roi = report?.roi ?? 0;
  const topProducts = report?.topProducts ?? [];
  const monthlyData = report?.monthlyData ?? [];
  const monthlyTotal = monthlyData.reduce((a, b) => a + b.profit, 0);

  const exportCSV = () => {
    if (!report) {
      toast.error("Chưa có dữ liệu để xuất");
      return;
    }

    // Build CSV content
    let csv = "\uFEFF"; // BOM for Excel UTF-8
    csv += "BÁO CÁO KINH DOANH POKÉMON TRADING\n\n";
    csv += "TỔNG QUAN\n";
    csv += `Tổng đã mua,"${formatYen(totalBought)}"\n`;
    csv += `Tổng đã bán,"${formatYen(totalSold)}"\n`;
    csv += `Lợi nhuận,"${formatYen(totalProfit)}"\n`;
    csv += `ROI,${roi.toFixed(1)}%\n\n`;

    if (monthlyData.length > 0) {
      csv += "LỢI NHUẬN THEO THÁNG\n";
      csv += "Tháng,Lợi nhuận (¥)\n";
      monthlyData.forEach((item: any) => {
        csv += `${item.month},${item.profit}\n`;
      });
      csv += "\n";
    }

    if (topProducts.length > 0) {
      csv += "TOP SẢN PHẨM SINH LỜI\n";
      csv += "STT,Tên sản phẩm,Loại,Lợi nhuận (¥)\n";
      topProducts.forEach((p: any, i: number) => {
        csv += `${i + 1},${p.name},${p.type},${Number(p.profit).toLocaleString()}\n`;
      });
    }

    // Download
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bao-cao-pokemon-trading-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Đã xuất báo cáo CSV!");
  };

  return (
    <div className="lx-bao-cao space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title-rgb text-2xl font-bold text-foreground">Báo Cáo</h1>
          <p className="text-muted-foreground text-sm mt-1">Phân tích hiệu quả kinh doanh</p>
        </div>
        <Button onClick={exportCSV} variant="outline" className="gap-2">
          <Download className="h-4 w-4" />
          Xuất CSV
        </Button>
      </div>

      {/* Summary */}
      <div>
        <div className="lx-section-label">Tổng quan</div>
        <div className="sgrid">
          <div className="scard"><small>Tổng đã mua</small><b>{formatYen(totalBought)}</b></div>
          <div className="scard"><small>Tổng đã bán</small><b>{formatYen(totalSold)}</b></div>
          <div className="scard"><small>Lợi nhuận</small><b className={totalProfit >= 0 ? "mint" : "dn"}>{formatSignedYen(totalProfit)}</b></div>
          <div className="scard"><small>ROI</small><b>{roi.toFixed(1)}%</b></div>
        </div>
      </div>

      {/* Monthly Chart */}
      <div>
        <div className="lx-section-label">Lợi nhuận theo tháng</div>
        {monthlyData.length > 0 ? (
          <LucianBar095 monthlyData={monthlyData} />
        ) : (
          <div className="h-[300px] flex items-center justify-center text-muted-foreground text-sm">
            Chưa có dữ liệu để hiển thị
          </div>
        )}
      </div>

      {/* Monthly Detail Table */}
      {monthlyData.length > 0 && (
        <div>
          <div className="lx-section-label">Chi tiết theo tháng</div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Tháng</th><th>Lợi nhuận</th></tr></thead>
              <tbody>
                {monthlyData.map((item) => (
                  <tr key={item.month}><td>{toReportMonth(item).full}</td><td className={item.profit >= 0 ? "p" : "n"}>{formatSignedYen(item.profit)}</td></tr>
                ))}
              </tbody>
              <tfoot><tr><td>Tổng 12 tháng</td><td className={monthlyTotal >= 0 ? "p" : "n"}>{formatSignedYen(monthlyTotal)}</td></tr></tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Top Products */}
      <div>
        <div className="lx-section-label">Top sản phẩm sinh lời</div>
        {topProducts.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground text-sm">
            Chưa có dữ liệu
          </div>
        ) : (
          <div className="space-y-2">
            {topProducts.map((product: any, i: number) => (
              <div key={i} className="trow">
                <span className="trank">{i + 1}</span>
                <span>
                  <b>{product.name}</b>
                  <span className="lx-trow-sub"><ProductTypeBadge type={product.type} compact /></span>
                </span>
                <em className={Number(product.profit) < 0 ? "dn" : undefined}>{formatSignedYen(Number(product.profit))}</em>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
