import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation } from 'wouter';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clsx } from 'clsx';
import { announceBrowserSessionReset } from "@/lib/browserAccountData";
import "../styles/lucian-dang-nhap-fx.css";

type AuthScreen = "login" | "register" | "forgot";

export default function Login() {
  const [, setLocation] = useLocation();
  const [screen, setScreen] = useState<AuthScreen>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState(() => {
    const reason = new URLSearchParams(window.location.search).get("authError");
    if (reason === "google_not_configured") return "Google chưa được cấu hình trên máy chủ.";
    return reason ? "Đăng nhập Google chưa thành công. Vui lòng thử lại." : "";
  });

  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitOk, setSubmitOk] = useState(false);

  // Hiệu ứng pill trượt (#039) cho tab Đăng nhập / Đăng ký: đo vị trí tab
  // thật rồi đặt --x/--w cho pill; khi đổi tab, pill được đặt về vị trí tab
  // trước (tắt transition) rồi mới trượt sang tab mới.
  const prevTabRef = useRef(0);
  const tabsNodeRef = useRef<HTMLDivElement | null>(null);
  const layoutPill = (animate: boolean) => {
    const node = tabsNodeRef.current;
    if (!node) return;
    const pill = node.querySelector<HTMLElement>("[data-lfx-pill]");
    const tabs = node.querySelectorAll<HTMLElement>("[data-lfx-tab]");
    if (!pill || tabs.length < 2) return;
    const cur = screen === "register" ? 1 : 0;
    const place = (i: number) => {
      pill.style.setProperty("--x", `${tabs[i].offsetLeft}px`);
      pill.style.setProperty("--w", `${tabs[i].offsetWidth}px`);
    };
    if (animate && prevTabRef.current !== cur) {
      pill.style.transition = "none";
      place(prevTabRef.current);
      void pill.offsetWidth;
      pill.style.transition = "";
    }
    place(cur);
    prevTabRef.current = cur;
  };
  const setTabsNode = (node: HTMLDivElement | null) => {
    tabsNodeRef.current = node;
    if (node) layoutPill(true);
  };
  useEffect(() => {
    const onResize = () => layoutPill(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [screen]);

  // Ô nhập OTP 6 ô (#406): nguồn sự thật duy nhất vẫn là chuỗi otpCode —
  // 6 ô chỉ là khung nhìn trên cùng chuỗi đó (chữ số đóng gói theo thứ tự,
  // không để khoảng trống giữa chuỗi). Mọi thao tác đều viết qua otpCode
  // và di chuyển focus giữa các ô như script gốc của phần tử.
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const focusOtpBox = (j: number) => {
    if (j >= 0 && j < 6) otpRefs.current[j]?.focus({ preventScroll: true });
  };
  const fillOtp = (i: number, text: string) => {
    const ds = text.replace(/\D/g, "");
    if (!ds) return;
    const start = ds.length >= 6 ? 0 : Math.min(i, otpCode.length);
    const next = (otpCode.slice(0, start) + ds + otpCode.slice(start + ds.length)).slice(0, 6);
    setOtpCode(next);
    if (next.length >= 6) {
      otpRefs.current.forEach((el) => el?.blur());
    } else {
      // Ô trống đầu tiên trong chuỗi đóng gói nằm ngay sau phần đã điền.
      focusOtpBox(next.length);
    }
  };
  const handleOtpChange = (i: number, raw: string) => {
    const v = raw.replace(/\D/g, "");
    const old = otpCode[i] ?? "";
    if (!v) {
      if (old) setOtpCode(otpCode.slice(0, i) + otpCode.slice(i + 1));
      return;
    }
    let add = v;
    if (old && v.length > 1) add = v.indexOf(old) === 0 ? v.slice(old.length) : v.slice(0, v.length - old.length) || v;
    fillOtp(i, add);
  };
  const handleOtpKeyDown = (i: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (otpCode[i]) {
        setOtpCode(otpCode.slice(0, i) + otpCode.slice(i + 1));
        focusOtpBox(i);
      } else if (i > 0) {
        setOtpCode(otpCode.slice(0, i - 1) + otpCode.slice(i));
        focusOtpBox(i - 1);
      }
    } else if (e.key === "ArrowLeft" && i > 0) {
      e.preventDefault();
      focusOtpBox(i - 1);
    } else if (e.key === "ArrowRight" && i < 5) {
      e.preventDefault();
      focusOtpBox(i + 1);
    }
  };
  const handleOtpPaste = (i: number, e: React.ClipboardEvent) => {
    const t = e.clipboardData?.getData("text");
    if (!t) return;
    e.preventDefault();
    fillOtp(i, t);
  };

  const post = async (path: string, body: any) => {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || err.message || `Lỗi ${res.status}`);
    }
    return res.json();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitOk(false);
    setLoading(true);
    try {
      if (screen === "login") {
        await post("/api/auth/login", { email, password, rememberMe });
        setSubmitOk(true);
        announceBrowserSessionReset();
        setLocation("/thong-ke");
        window.location.href = "/thong-ke";
      } else if (screen === "register") {
        await post("/api/auth/register", { name, email, password, rememberMe });
        setSubmitOk(true);
        announceBrowserSessionReset();
        setLocation("/thong-ke");
        window.location.href = "/thong-ke";
      } else if (!otpSent) {
        await post("/api/auth/password/forgot", { email });
        setOtpSent(true);
        setNotice("Nếu email đã đăng ký, mã xác nhận đã được gửi và có hiệu lực 10 phút.");
      } else {
        await post("/api/auth/password/reset", { email, code: otpCode, password });
        setSubmitOk(true);
        setNotice("Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.");
        setOtpCode("");
        setOtpSent(false);
        setPassword("");
        setScreen("login");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.15, delayChildren: 0.2 }
    }
  };

  const itemVariants = {
    hidden: { y: 24, opacity: 0 },
    show: { y: 0, opacity: 1, transition: { duration: 0.5, ease: [0.25, 0.1, 0.25, 1] as const } }
  };

  const isEmailStep = screen === "login" || screen === "register";
  const title = {
    login: "Đăng nhập",
    register: "Tạo tài khoản",
    forgot: "Quên mật khẩu",
  }[screen];

  return (
    <div className="login-fx keep-dark relative min-h-[100dvh] flex items-center justify-center px-4 bg-slate-950 overflow-hidden font-sans pt-[env(safe-area-inset-top,12px)] pb-[env(safe-area-inset-bottom,12px)]">
      {/* CSS Keyframes cho hiệu ứng RGB Animation sống động */}
      <style>{`
        @keyframes rgb-flow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes rgb-glow {
          0% { filter: drop-shadow(0 0 15px rgba(255, 0, 128, 0.7)); }
          25% { filter: drop-shadow(0 0 15px rgba(0, 112, 243, 0.7)); }
          50% { filter: drop-shadow(0 0 20px rgba(0, 223, 216, 0.7)); }
          75% { filter: drop-shadow(0 0 15px rgba(0, 255, 136, 0.7)); }
          100% { filter: drop-shadow(0 0 15px rgba(255, 0, 128, 0.7)); }
        }
        .rgb-text-animated {
          background: linear-gradient(90deg, #ff007f, #7928ca, #0070f3, #00dfd8, #00ff88, #ffdd00, #ff007f);
          background-size: 300% 300%;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          animation: rgb-flow 4s ease infinite, rgb-glow 4s ease infinite;
        }
        .rgb-border-animated {
          background: linear-gradient(90deg, #ff007f, #7928ca, #0070f3, #00dfd8, #00ff88, #ffdd00, #ff007f);
          background-size: 300% 300%;
          animation: rgb-flow 4s ease infinite;
        }
      `}</style>

      <div className="absolute inset-0 bg-cover bg-center opacity-40" style={{ backgroundImage: "url('/login-bg.jpg')" }} />
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]" />

      {/* Luxury Blobs - khối màu chuyển động phía sau */}
      <motion.div
        animate={{ x: [0, 40, -40, 0], y: [0, 30, -30, 0], rotate: [0, 15, -15, 0] }}
        transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
        className="absolute top-[-15%] left-[-15%] w-[500px] h-[500px] rounded-full bg-yellow-400/20 blur-[120px] pointer-events-none"
      />
      <motion.div
        animate={{ x: [0, -50, 50, 0], y: [0, -40, 40, 0], rotate: [0, -20, 20, 0] }}
        transition={{ duration: 15, repeat: Infinity, ease: "linear", delay: 2 }}
        className="absolute top-[-10%] right-[-10%] w-[400px] h-[400px] rounded-full bg-blue-500/20 blur-[100px] pointer-events-none"
      />
      <motion.div
        animate={{ x: [0, 30, -30, 0], y: [0, -20, 20, 0], rotate: [0, 10, -10, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: "linear", delay: 4 }}
        className="absolute bottom-[-15%] left-[10%] w-[600px] h-[600px] rounded-full bg-purple-500/15 blur-[140px] pointer-events-none"
      />

      <motion.div 
        initial={{ scale: 0.85, filter: "blur(20px)", opacity: 0 }}
        animate={{ scale: 1, filter: "blur(0px)", opacity: 1 }}
        transition={{ duration: 0.7, ease: "easeOut" }}
        className="relative z-10 w-full max-w-sm space-y-4 rounded-3xl border border-white/10 bg-slate-900/40 backdrop-blur-xl p-8 shadow-2xl overflow-hidden"
      >
        {/* Dải viền LED RGB ở mép trên card */}
        <div className="absolute top-0 left-0 right-0 h-[2.5px] rgb-border-animated" />

        <motion.div variants={itemVariants} initial="hidden" animate="show" className="space-y-2">
          <h1 className="text-center text-2xl font-black tracking-widest uppercase rgb-text-animated select-none">
            TCG MANAGER
          </h1>
          <p className="text-center text-xs text-slate-400">{title}</p>
        </motion.div>

        <AnimatePresence mode="wait">
          <motion.div
            key={screen}
            variants={containerVariants}
            initial="hidden"
            animate="show"
            exit={{ opacity: 0, x: 10 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            {isEmailStep && (
              <div className="space-y-4">
                <Button type="button" variant="outline" className="w-full bg-white/5 border-slate-700 text-white hover:bg-white/10" onClick={() => window.location.assign("/api/auth/google")}>
                  <span className="mr-2 font-bold text-blue-400">G</span> Tiếp tục với Google
                </Button>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span className="h-px flex-1 bg-slate-700" />hoặc dùng email<span className="h-px flex-1 bg-slate-700" />
                </div>
                <div ref={setTabsNode} className="lfx-tabs grid grid-cols-2 rounded-lg bg-slate-950/50 p-1 border border-slate-800">
                  <span data-lfx-pill className="lfx-pill" aria-hidden="true" />
                  <button type="button" data-lfx-tab onClick={() => { setScreen("login"); setError(""); setNotice(""); setSubmitOk(false); }} className={clsx("lfx-tab rounded-md px-3 py-2 text-sm transition-all", screen === "login" ? "text-white" : "text-slate-400 hover:text-slate-200")}>
                    Đăng nhập
                  </button>
                  <button type="button" data-lfx-tab onClick={() => { setScreen("register"); setError(""); setNotice(""); setSubmitOk(false); }} className={clsx("lfx-tab rounded-md px-3 py-2 text-sm transition-all", screen === "register" ? "text-white" : "text-slate-400 hover:text-slate-200")}>
                    Đăng ký
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {screen === "register" && (
                <div className={clsx("lfx-field space-y-2", name && "is-filled")}>
                  <Label htmlFor="name" className="text-slate-300 text-xs ml-1">Tên hiển thị</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required className="bg-slate-950/50 border-slate-700 text-white h-12 focus:ring-yellow-400" />
                </div>
              )}
              {isEmailStep && (
                <div className={clsx("lfx-field space-y-2", email && "is-filled")}>
                  <Label htmlFor="email" className="text-slate-300 text-xs ml-1">Email</Label>
                  <Input id="email" name="username" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username email" required className="bg-slate-950/50 border-slate-700 text-white h-12 focus:ring-yellow-400" />
                </div>
              )}
              {screen === "forgot" && (
                <div className={clsx("lfx-field space-y-2", email && "is-filled")}>
                  <Label htmlFor="forgot-email" className="text-slate-300 text-xs ml-1">Email đăng ký</Label>
                  <Input id="forgot-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username email" required className="bg-slate-950/50 border-slate-700 text-white h-12 focus:ring-yellow-400" />
                </div>
              )}
              {otpSent && screen === "forgot" && (
                <div className={clsx("lfx-otp space-y-2", otpCode.length === 6 && "is-complete")}>
                  <Label htmlFor="otp-code" className="text-slate-300 text-xs ml-1">Mã xác nhận (6 số trong Gmail)</Label>
                  <div className="lfx-otp-row" role="group" aria-label="Mã xác nhận 6 số">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className={clsx("lfx-otp-b", otpCode[i] && "is-fill")}>
                        <input
                          ref={(el) => { otpRefs.current[i] = el; }}
                          id={i === 0 ? "otp-code" : undefined}
                          className="lfx-otp-in"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          autoComplete={i === 0 ? "one-time-code" : "off"}
                          aria-label={`Số thứ ${i + 1}`}
                          value={otpCode[i] ?? ""}
                          onChange={(e) => handleOtpChange(i, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(i, e)}
                          onPaste={(e) => handleOtpPaste(i, e)}
                          required
                        />
                        <span key={otpCode[i] ?? ""} className={clsx("lfx-otp-g", otpCode[i] && "is-pop")} aria-hidden="true">{otpCode[i] ?? ""}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {(screen === "login" || screen === "register") && (
                <div className={clsx("lfx-field space-y-2", password && "is-filled")}>
                  <Label htmlFor="password" className="text-slate-300 text-xs ml-1">Mật khẩu</Label>
                  <Input id="password" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={screen === "login" ? "current-password" : "new-password"} minLength={screen === "register" ? 8 : undefined} maxLength={128} required className="bg-slate-950/50 border-slate-700 text-white h-12 focus:ring-yellow-400" />
                  {screen === "register" && <p className="text-[10px] text-slate-400 ml-1">Mật khẩu cần ít nhất 8 ký tự.</p>}
                </div>
              )}
              {screen === "forgot" && otpSent && (
                <div className={clsx("lfx-field space-y-2", password && "is-filled")}>
                  <Label htmlFor="new-password" className="text-slate-300 text-xs ml-1">Mật khẩu mới</Label>
                  <Input id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required className="bg-slate-950/50 border-slate-700 text-white h-12 focus:ring-yellow-400" />
                  <p className="text-[10px] text-slate-400 ml-1">Mật khẩu cần ít nhất 8 ký tự.</p>
                </div>
              )}
              {isEmailStep && (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300 ml-1">
                  <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} className="h-4 w-4 accent-yellow-400" />
                  Ghi nhớ đăng nhập trên thiết bị này (30 ngày)
                </label>
              )}
              {notice && <p role="status" className="text-sm text-emerald-400 ml-1">{notice}</p>}
              {error && <p role="alert" className="text-sm text-red-400 ml-1">{error}</p>}
              <motion.div variants={itemVariants} initial="hidden" animate="show" className="w-full">
                <Button
                  type="submit"
                  disabled={loading}
                  aria-busy={loading}
                  className={clsx("lfx-go w-full h-12 rounded-xl transition-all active:scale-95 bg-black/85 hover:bg-black border border-white/20 shadow-lg relative overflow-hidden group cursor-pointer", loading && "is-busy", submitOk && "is-ok")}
                >
                  <div className="lfx-go-rgb absolute inset-0 rgb-border-animated opacity-25 group-hover:opacity-45 transition-opacity pointer-events-none" />
                  <span className="lfx-go-label relative z-10 text-base font-black tracking-wider uppercase rgb-text-animated">
                    {loading ? "Đang xử lý..." : screen === "login" ? "Đăng Nhập" : screen === "register" ? "Tạo tài khoản và đăng nhập" : otpSent ? "Đặt lại mật khẩu" : "Gửi mã xác nhận"}
                  </span>
                  <i className="lfx-go-spin" aria-hidden="true" />
                  <svg className="lfx-go-check" viewBox="0 0 22 22" aria-hidden="true"><path d="M5.5 11.5l4 4L17 7.5" /></svg>
                </Button>
              </motion.div>
            </form>
            {screen === "login" && <button type="button" onClick={() => { setScreen("forgot"); setError(""); setNotice(""); setOtpSent(false); setSubmitOk(false); }} className="w-full text-center text-xs text-sky-400 hover:underline transition-colors">Quên mật khẩu?</button>}
            {screen === "forgot" && <button type="button" onClick={() => { setScreen("login"); setError(""); setNotice(""); setOtpSent(false); setSubmitOk(false); }} className="w-full text-center text-xs text-slate-400 hover:underline transition-colors">Quay lại đăng nhập</button>}
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
