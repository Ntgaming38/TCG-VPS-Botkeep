import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
const login = read("client/src/pages/Login.tsx");

describe("Ghi nhớ đăng nhập 30 ngày (remember-me)", () => {
  it("chỉ gửi lựa chọn ghi nhớ cho máy chủ để tạo cookie phiên HttpOnly", () => {
    expect(login).toContain('post("/api/auth/login", { email, password, rememberMe })');
    expect(login).toContain('post("/api/auth/register", { name, email, password, rememberMe })');
    expect(read("server/_core/localAuth.ts")).toContain("rememberMe ? REMEMBERED_SESSION_MS : DEFAULT_SESSION_MS");
    expect(read("server/_core/cookies.ts")).toContain("httpOnly: true");
  });

  it("không lưu thông tin xác thực và xóa dữ liệu cũ khi mở app", () => {
    expect(login).not.toContain("localStorage");
    expect(login).not.toContain("sessionStorage");
    expect(read("client/src/main.tsx")).toContain("purgeLegacyBrowserAccountData();");
  });

  it("giữ nguyên autocomplete cho trình duyệt quản lý mật khẩu", () => {
    expect(login).toContain('autoComplete="username email"');
    expect(login).toContain('autoComplete={screen === "login" ? "current-password" : "new-password"}');
    expect(login).toContain("Ghi nhớ đăng nhập trên thiết bị này (30 ngày)");
  });
});
