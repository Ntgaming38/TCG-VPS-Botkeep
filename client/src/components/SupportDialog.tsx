import { version as appVersion } from "../../../package.json";
import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ExternalLink, QrCode, MessageCircle, Send, Sparkles, Video, Share2, Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { AIAssistantDialog } from "@/components/AIAssistantDialog";
import { AI_CHAT_SETTINGS_EVENT, getAiChatEnabled } from "@/lib/aiChatSettings";

interface SupportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const supportSuggestions = [
  {
    id: "login",
    question: "Không nhận được mã đặt lại mật khẩu?",
    answer: "Ở trang Đăng nhập, chọn Quên mật khẩu? để yêu cầu mã xác nhận. Kiểm tra lại địa chỉ email đã nhập và thư mục Spam.",
  },
  {
    id: "shipping",
    question: "Thêm mã vận đơn ở đâu?",
    answer: "Mở Quản lý hàng đang giao, chọn Cập nhật ở đơn cần sửa. Nhập mã vận đơn rồi bấm Lưu giao hàng. Nếu đơn chưa được theo dõi, chọn Thêm đơn giao hàng trước.",
  },
  {
    id: "chyusen",
    question: "Xem kết quả bốc thăm ở đâu?",
    answer: "Mở Chyusen để xem trạng thái các lượt đang theo dõi. Bấm nút chuông để xem nhắc hạn và thông báo kết quả.",
  },
] as const;

export function SupportDialog({ open, onOpenChange }: SupportDialogProps) {
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiEnabled, setAiEnabled] = useState<boolean>(() => getAiChatEnabled());

  useEffect(() => {
    const sync = () => setAiEnabled(getAiChatEnabled());
    window.addEventListener(AI_CHAT_SETTINGS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AI_CHAT_SETTINGS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    toast.success(`Đã sao chép ${label}!`);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-cols-1 max-w-md bg-slate-950/95 border border-white/15 text-white backdrop-blur-2xl shadow-2xl p-6 rounded-3xl overflow-y-auto max-h-[88dvh]">
        {/* Dải LED RGB trên đỉnh Card */}
        <div
          className="absolute top-0 left-0 right-0 h-[2.5px]"
          style={{
            background: "linear-gradient(90deg, #ff007f, #7928ca, #0070f3, #00dfd8, #00ff88, #ffdd00, #ff007f)",
            backgroundSize: "300% 300%",
            animation: "rgb-flow 4s ease infinite",
          }}
        />

        <DialogHeader className="text-center pt-2">
          <div className="mx-auto w-12 h-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center mb-2 shadow-[0_0_20px_rgba(0,212,255,0.4)]">
            <MessageCircle className="w-6 h-6 text-cyan-400" />
          </div>
          <DialogTitle className="text-xl sm:text-2xl font-black uppercase tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 via-pink-400 to-cyan-400">
            Trung Tâm Hỗ Trợ TCG
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-white/75">
            Liên hệ trực tiếp với Admin để được hỗ trợ kỹ thuật, tài khoản hoặc giao dịch
          </DialogDescription>
        </DialogHeader>

        <section aria-label="Gợi ý câu hỏi" className="rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5">
          <p className="text-xs font-semibold text-white/80">Gợi ý câu hỏi</p>
          <Accordion type="single" collapsible>
            {supportSuggestions.map(({ id, question, answer }) => (
              <AccordionItem key={id} value={id} className="border-white/10">
                <AccordionTrigger className="min-h-11 items-center gap-2 py-2.5 text-white hover:no-underline [&>svg]:text-white/70">
                  {question}
                </AccordionTrigger>
                <AccordionContent className="pb-3 text-xs leading-relaxed text-white/80 sm:text-sm">
                  {answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>

        <div className="space-y-3.5 my-3">
          {/* 0. TRỢ LÝ AI — nằm trên cùng, trước kênh Telegram */}
          {aiEnabled && (
            <div className="rounded-2xl border border-violet-500/30 bg-violet-950/30 p-3.5 transition-all hover:border-violet-400/60 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center text-violet-300 shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-violet-200">Trợ lý AI</h4>
                    <p className="text-xs text-violet-400/80">Hỏi đáp kho, lãi & Chyusen</p>
                  </div>
                </div>

                <button
                  onClick={() => setAiOpen(true)}
                  aria-label="Mở Trợ lý AI"
                  className="inline-flex items-center justify-center h-8 px-3 text-xs font-bold rounded-md bg-violet-500 hover:bg-violet-400 text-white transition-colors"
                >
                  Chat
                </button>
              </div>
            </div>
          )}

          {/* 1. KÊNH TELEGRAM */}
          <div className="rounded-2xl border border-sky-500/30 bg-sky-950/30 p-3.5 transition-all hover:border-sky-400/60 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-sky-200">Telegram</h4>
                  <p className="text-xs text-sky-400/80 font-mono">@Gen_G_VN</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowQr(!showQr)}
                  className="h-8 px-2.5 text-xs bg-sky-500/10 border-sky-500/30 text-sky-300 hover:bg-sky-500/20"
                >
                  <QrCode className="w-3.5 h-3.5 mr-1" />
                  {showQr ? "Đóng QR" : "Mã QR"}
                </Button>
                <a
                  href="https://t.me/Gen_G_VN"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center h-8 px-3 text-xs font-bold rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors"
                >
                  Chat <ExternalLink className="w-3 h-3 ml-1" />
                </a>
              </div>
            </div>

            {/* Hiển thị Mã QR Telegram */}
            {showQr && (
              <div className="mt-3.5 pt-3 border-t border-sky-500/20 flex flex-col items-center">
                <div className="relative p-2 bg-black rounded-2xl border border-sky-400/40 shadow-xl overflow-hidden max-w-[240px]">
                  <img
                    src="/telegram-qr.png"
                    alt="Telegram QR Code Gen/G_VN"
                    className="w-full rounded-xl object-contain max-h-[200px]"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-2 text-center">
                  Mở camera điện thoại hoặc ứng dụng Telegram để quét mã
                </p>
              </div>
            )}
          </div>

          {/* 2. KÊNH FACEBOOK */}
          <div className="rounded-2xl border border-blue-500/30 bg-blue-950/30 p-3.5 transition-all hover:border-blue-400/60 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-400 shrink-0 font-black text-lg">
                  f
                </div>
                <div>
                  <h4 className="font-bold text-sm text-blue-200">Facebook</h4>
                  <p className="text-xs text-blue-400/80">Nguyễn Trọng Thủy (Admin)</p>
                </div>
              </div>

              <a
                href="https://www.facebook.com/profile.php?id=100009901756563"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center h-8 px-3 text-xs font-bold rounded-md bg-blue-600 hover:bg-blue-500 text-white transition-colors"
              >
                Nhắn tin <ExternalLink className="w-3 h-3 ml-1" />
              </a>
            </div>
          </div>

          {/* 3. KÊNH TIKTOK */}
          <div className="rounded-2xl border border-pink-500/30 bg-pink-950/20 p-3.5 transition-all hover:border-pink-400/60 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-pink-500/20 border border-pink-400/30 flex items-center justify-center text-pink-400 shrink-0">
                  <Video className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-pink-200">TikTok</h4>
                  <p className="text-xs text-pink-400/80">@gen.g_38</p>
                </div>
              </div>

              <a
                href="https://www.tiktok.com/@gen.g_38"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center h-8 px-3 text-xs font-bold rounded-md bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-400 hover:to-rose-400 text-white transition-colors"
              >
                Xem kênh <ExternalLink className="w-3 h-3 ml-1" />
              </a>
            </div>
          </div>
        </div>

        <div className="text-center pt-1 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
          <a href="https://github.com/Ntgaming38/TCG-VPS-Botkeep/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">TCG Manager v{appVersion} · Ghi chú bản vá</a>
          <button
            onClick={() => copyToClipboard("https://t.me/Gen_G_VN", "link Telegram")}
            className="hover:text-white inline-flex items-center gap-1 transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
            <span>Sao chép link Telegram</span>
          </button>
        </div>
      </DialogContent>
      <AIAssistantDialog open={aiOpen} onOpenChange={setAiOpen} />
    </Dialog>
  );
}

