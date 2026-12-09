import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { DollarSign, LayoutDashboard, ShoppingCart, Ticket, Warehouse } from "lucide-react";
import "../styles/lucian-khung-app.css";

/**
 * Thanh điều hướng dưới cho bố cục điện thoại, gắn theo lựa chọn trong
 * DashboardLayout. Khung kiểu Facebook (chủ app chốt 2026-12-07): viên
 * thuốc trắng nổi tách khỏi mép màn hình, chỉ icon, tab đang mở nằm
 * trong viên nền nhạt trượt theo lò xo (cơ chế --x từ Lucian #041).
 * Các tab vẫn là link điều hướng thật với aria-current + aria-label;
 * mục Chyusen mang chấm đỏ khi còn thông báo Chyusen chưa đọc — cùng
 * nguồn số đếm với chấm/badge ở sidebar.
 */
const TAB_ITEMS = [
  { icon: LayoutDashboard, label: "Thống kê", path: "/thong-ke" },
  { icon: Warehouse, label: "Kho hàng", path: "/kho-hang" },
  { icon: DollarSign, label: "Bán hàng", path: "/ban-hang" },
  { icon: ShoppingCart, label: "Mua hàng", path: "/mua-hang" },
  { icon: Ticket, label: "Chyusen", path: "/chyusen" },
] as const;

function isTabActive(location: string, path: string) {
  return location === path || location.startsWith(`${path}/`);
}

export default function MobileTabBar({ chyusenUnreadCount = 0 }: { chyusenUnreadCount?: number }) {
  const [location] = useLocation();
  const [hidden, setHidden] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);

  /* Facebook-style hide on scroll (owner's call, 2026-12-09): scrolling
     down slides the pill away, scrolling up (or reaching the top)
     brings it back. A small accumulated-delta threshold keeps it from
     flickering on jitter; route changes always show it again. */
  useEffect(() => {
    setHidden(false);
    let lastY = window.scrollY;
    let accumulated = 0;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        const delta = y - lastY;
        lastY = y;
        if (y < 80) {
          accumulated = 0;
          setHidden(false);
          return;
        }
        accumulated += delta;
        if (accumulated > 24) {
          setHidden(true);
          accumulated = 0;
        } else if (accumulated < -24) {
          setHidden(false);
          accumulated = 0;
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [location]);
  const animRef = useRef({ x: 0, v: 0, target: 0, raf: 0, mounted: false });
  const activeIndex = TAB_ITEMS.findIndex((item) => isTabActive(location, item.path));

  /* #041 spring mechanics (verbatim constants): the notch/bubble position
     --x chases the active tab's centre with a spring (0.16 / 0.42);
     reduced motion snaps instantly. Runs once per active-tab change and
     re-snaps on resize; the rAF loop and listener are cleaned up. */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const st = animRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const centerOf = (index: number) => {
      if (index < 0) return null;
      const tab = root.querySelectorAll(".u041-tab")[index];
      if (!tab) return null;
      const r = tab.getBoundingClientRect();
      const rr = root.getBoundingClientRect();
      if (rr.width === 0) return null;
      return r.left + r.width / 2 - rr.left;
    };
    const apply = () => root.style.setProperty("--x", `${st.x}px`);
    const step = () => {
      const a = (st.target - st.x) * 0.16 - st.v * 0.42;
      st.v += a;
      st.x += st.v;
      apply();
      if (Math.abs(st.target - st.x) > 0.3 || Math.abs(st.v) > 0.3) {
        st.raf = requestAnimationFrame(step);
      } else {
        st.x = st.target;
        st.v = 0;
        apply();
        st.raf = 0;
      }
    };
    const goTo = (snap: boolean) => {
      const c = centerOf(activeIndex);
      if (c === null) return;
      st.target = c;
      if (snap || reduced) {
        st.x = c;
        st.v = 0;
        apply();
        return;
      }
      if (!st.raf) st.raf = requestAnimationFrame(step);
    };
    goTo(!animRef.current.mounted);
    animRef.current.mounted = true;
    const onResize = () => goTo(true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (st.raf) {
        cancelAnimationFrame(st.raf);
        st.raf = 0;
      }
    };
  }, [activeIndex]);

  // Owner's rule (2026-12-09): the pill bar shows only on the Thống kê
  // page; every other section hides it entirely (navigation there goes
  // through the sidebar sheet).
  if (location !== "/thong-ke") return null;

  return (
    <nav
      ref={rootRef}
      aria-label="Điều hướng nhanh"
      className={`mobile-tabbar fixed inset-x-0 bottom-0 z-50 ux u041 lx-khung${activeIndex < 0 ? " u041-idle" : ""}${hidden ? " u041-hidden" : ""}`}
    >
      <div className="u041-bar" aria-hidden="true" />
      <span className="u041-bub" aria-hidden="true" />
      <ul className="u041-tabs">
        {TAB_ITEMS.map((item) => {
          const active = isTabActive(location, item.path);
          const Icon = item.icon;
          return (
            <li key={item.path}>
              <Link
                href={item.path}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                className="u041-tab"
              >
                <span className="u041-ic" aria-hidden="true">
                  <Icon />
                </span>
                {item.path === "/chyusen" && chyusenUnreadCount > 0 && (
                  <span className="u041-bd tab-dot bg-red-500" aria-hidden="true" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
