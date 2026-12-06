import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const center = readFileSync("client/src/components/NotificationCenter.tsx", "utf8");
const css = readFileSync("client/src/index.css", "utf8");

describe("Vùng an toàn của bảng thông báo", () => {
  it("dùng khung ở ngoài thanh trên và chừa vùng an toàn ở bốn cạnh", () => {
    expect(center).toMatch(/<DropdownMenuPortal forceMount>[\s\S]*?ref=\{setSafeBounds\}[\s\S]*?<\/DropdownMenuPortal>/);
    expect(center).toContain("collisionBoundary={safeBounds}");
    expect(center).toContain("--radix-dropdown-menu-content-available-width");

    const bounds = css.match(/\.notification-menu-bounds\s*\{([^}]+)\}/)?.[1];
    expect(bounds).toContain("position: fixed");
    expect(bounds).toContain("var(--safe-top, env(safe-area-inset-top, 0px))");
    for (const side of ["right", "bottom", "left"]) {
      expect(bounds).toContain(`env(safe-area-inset-${side}, 0px)`);
    }
    expect(css).toMatch(/@media \(display-mode: standalone\)\s*\{\s*:root\s*\{\s*--safe-top: max\(env\(safe-area-inset-top, 0px\), 59px\)/);
  });

  it("chỉ cho danh sách cuộn để tiêu đề và nút xem tất cả giữ vị trí", () => {
    expect(center).toContain("flex-col overflow-hidden");
    expect(center).toContain("flex shrink-0 items-center justify-between");
    expect(center).toContain("min-h-0 max-h-[360px] overflow-y-auto");
    expect(center).toMatch(/<DropdownMenuItem className="[^"]*\bshrink-0\b[^"]*"[^\n]*>Xem tất cả/);
  });
});
