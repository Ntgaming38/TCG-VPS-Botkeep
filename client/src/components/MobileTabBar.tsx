import { useLayoutEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { DollarSign, LayoutDashboard, ShoppingCart, Ticket, Warehouse } from "lucide-react";
import "../styles/lucian-khung-app.css";

/**
 * Thanh điều hướng dưới cho bản điện thoại (chỉ hiện dưới breakpoint md,
 * và DashboardLayout chỉ gắn nó khi isMobile). Dán sát mép dưới màn hình.
 * Trình bày theo Lucian #041 (bản demo khung app đã duyệt): bong bóng đỏ
 * nổi lên trên tab đang mở, mép trên của thanh lõm xuống theo bong bóng
 * và trượt theo lò xo; chỉ tab đang mở mới hiện chữ. Các tab vẫn là link
 * điều hướng thật với aria-current; mục Chyusen mang chấm đỏ khi còn
 * thông báo Chyusen chưa đọc — cùng nguồn số đếm với chấm/badge ở sidebar.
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
  const rootRef = useRef<HTMLElement | null>(null);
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

  return (
    <nav
      ref={rootRef}
      aria-label="Điều hướng nhanh"
      className={`mobile-tabbar fixed inset-x-0 bottom-0 z-50 border-t border-white/10 md:hidden ux u041 lx-khung${activeIndex < 0 ? " u041-idle" : ""}`}
    >
      <span className="u041-shadow" aria-hidden="true" />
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
                className="u041-tab"
              >
                <span className="u041-ic" aria-hidden="true">
                  <Icon />
                </span>
                {item.path === "/chyusen" && chyusenUnreadCount > 0 && (
                  <span className="u041-bd tab-dot bg-red-500" aria-hidden="true" />
                )}
                <span className="u041-lab">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
