import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function clientFile(path: string) {
  return readFileSync(new URL(`../client/src/${path}`, import.meta.url), "utf8");
}

describe("Gợi ý hỗ trợ", () => {
  it("đặt nhãn trong nút chat và hiện bên cạnh nút trong bố cục đã đăng nhập", () => {
    const support = clientFile("components/SupportFloatingButton.tsx");
    expect(support).toMatch(/<button[\s\S]*?support-floating-hint[\s\S]*?Cần hỗ trợ\?[\s\S]*?<\/button>/);
    expect(clientFile("index.css")).toMatch(/#root:has\(\.app-topbar\) \.support-floating-hint \{\s*display: inline-block/);
  });

  it("có ba câu hỏi mở rộng trong hộp thoại hỗ trợ", () => {
    const dialog = clientFile("components/SupportDialog.tsx");
    expect(dialog).toContain('<Accordion type="single" collapsible>');
    expect(dialog).toContain("Không nhận được mã đặt lại mật khẩu?");
    expect(dialog).toContain("Thêm mã vận đơn ở đâu?");
    expect(dialog).toContain("Xem kết quả bốc thăm ở đâu?");
    expect(dialog).toMatch(/<AccordionTrigger[\s\S]*?\{question\}[\s\S]*?<AccordionContent[\s\S]*?\{answer\}/);
  });

  it("nút chat hỗ trợ nổi chỉ hiện ở mục Thống kê", () => {
    const support = clientFile("components/SupportFloatingButton.tsx");
    expect(support).toContain('if (location !== "/thong-ke") return null;');
  });
});
