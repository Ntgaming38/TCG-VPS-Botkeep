import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Bell, CheckCheck, Filter, Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation } from "wouter";
import "../styles/lucian-thong-bao.css";

const filters = [
  { value: "all", label: "Tất cả" }, { value: "unread", label: "Chưa đọc" }, { value: "chyusen", label: "抽選" },
  { value: "purchase", label: "Mua hàng" }, { value: "sale", label: "Bán hàng" }, { value: "marketplace", label: "Marketplace" },
  { value: "inventory", label: "Kho hàng" }, { value: "system", label: "Hệ thống" },
];

const notificationEmoji = (type: string) => type.includes("deadline") ? "🚨" : type.includes("result") ? "📢" : type.includes("source") ? "⚠️" : type.includes("won") ? "🎉" : type.includes("lost") ? "❌" : "🎟️";

const notificationGradient = (type: string) => type.includes("deadline") ? "linear-gradient(140deg,#B04FD0,#5B8CFF)" : type.includes("result") ? "linear-gradient(140deg,#3D8BFF,#8B6CFF)" : type.includes("source") ? "linear-gradient(140deg,#FFB547,#FF7A45)" : type.includes("won") ? "linear-gradient(140deg,#22C3A6,#119C72)" : type.includes("lost") ? "linear-gradient(140deg,#FF7A93,#D93A55)" : "linear-gradient(140deg,#22C3A6,#3D8BFF)";

export default function Notifications() {
  const [, setLocation] = useLocation();
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [panelOpen, setPanelOpen] = useState(true);
  const bellRef = useRef<HTMLButtonElement>(null);
  const utils = trpc.useUtils();
  const { data: notifications = [], isLoading } = trpc.chyusen.notifications.useQuery();
  const refresh = () => utils.chyusen.notifications.invalidate();
  const markRead = trpc.chyusen.markNotificationRead.useMutation({ onSuccess: refresh });
  const markAllRead = trpc.chyusen.markAllNotificationsRead.useMutation({ onSuccess: refresh });
  const remove = trpc.chyusen.deleteNotification.useMutation({ onSuccess: refresh });
  const visible = useMemo(() => notifications.filter((notification: any) => filter === "all" || filter === "unread" ? filter !== "unread" || !notification.isRead : notification.category === filter).sort((a: any, b: any) => sort === "newest" ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()), [filter, notifications, sort]);
  const unreadCount = notifications.filter((notification: any) => !notification.isRead).length;

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && panelOpen) {
      setPanelOpen(false);
      bellRef.current?.focus();
    }
  };

  return <div className="lx-thong-bao space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold"><span aria-hidden="true">🔔</span> <span className="page-title-rgb">Thông báo</span></h1><p className="mt-1 text-sm text-muted-foreground">Theo dõi các sự kiện quan trọng của TCG Manager.</p></div><Button variant="outline" onClick={() => markAllRead.mutate()} disabled={markAllRead.isPending}><CheckCheck className="mr-2 h-4 w-4" />Đánh dấu tất cả đã đọc</Button></div>
    {/* Lucian UX/UI Prompt #074 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#074 */}
    <div className={`ux u074 ${panelOpen ? "" : "is-closed"}`} onKeyDown={handlePanelKeyDown}>
      <div className="u074-top"><b>Notification Center</b><button ref={bellRef} className="u074-bell" type="button" aria-expanded={panelOpen} aria-label={`Thông báo, ${unreadCount} chưa đọc`} onClick={() => setPanelOpen(!panelOpen)}><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M5.5 15V10a5.5 5.5 0 0 1 11 0v5l1.5 1.5h-14zM9 18.5a2 2 0 0 0 4 0" /></svg><span className={`u074-badge ${unreadCount === 0 ? "zero" : ""}`} aria-hidden="true">{unreadCount}</span></button></div>
      <div className="u074-pan" role="region" aria-label="Danh sách thông báo" inert={!panelOpen}>
        <div className="u074-ph"><div className="ml-auto flex gap-2"><Select value={filter} onValueChange={setFilter}><SelectTrigger className="w-[150px]"><Filter className="mr-2 h-4 w-4" /><SelectValue /></SelectTrigger><SelectContent>{filters.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select><Select value={sort} onValueChange={(value) => setSort(value as "newest" | "oldest")}><SelectTrigger className="w-[135px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Mới nhất</SelectItem><SelectItem value="oldest">Cũ nhất</SelectItem></SelectContent></Select></div></div>
        <ul className="u074-list" aria-live="polite">{isLoading ? <li className="u074-it"><div><p className="py-8 text-center text-sm text-muted-foreground">Đang tải thông báo…</p></div></li> : visible.length === 0 ? <li className="u074-it"><div><p className="py-8 text-center text-sm text-muted-foreground"><Bell className="mx-auto mb-2 h-6 w-6" />Không có thông báo phù hợp.</p></div></li> : visible.map((notification: any) => <li key={notification.id} className="u074-it"><div><div className={`u074-row ${notification.isRead ? "read" : ""}`}><span className="u074-av" style={{ "--g": notificationGradient(notification.type) } as CSSProperties} aria-hidden="true"><em>{notificationEmoji(notification.type)}</em></span><button type="button" className="u074-hit" onClick={() => { if (!notification.isRead) markRead.mutate({ id: notification.id }); if (notification.entryId) setLocation("/chyusen"); }}><span className="u074-tx"><b>{notification.title}</b><span>{notification.message}</span><small>{new Date(notification.createdAt).toLocaleString("vi-VN")}</small></span></button><span className="u074-dot" aria-hidden="true" /><Button variant="ghost" size="icon" className="shrink-0" onClick={() => remove.mutate({ id: notification.id })} aria-label="Xóa thông báo"><Trash2 className="h-4 w-4 text-muted-foreground" /></Button></div></div></li>)}</ul>
      </div>
    </div>
  </div>;
}
