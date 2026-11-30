import { describe, expect, it } from "vitest";
import { authClientIp, authIpBucket, createAuthRateLimiter, parseTrustedAuthProxies } from "./authRateLimit";

describe("giới hạn đăng nhập", () => {
  it("giới hạn theo địa chỉ hoặc email và mở lại sau khi hết cửa sổ", () => {
    const attempt = createAuthRateLimiter(2, 5_000);
    expect(attempt("account-a", 0)).toBe(0);
    expect(attempt("account-a", 50)).toBe(0);
    expect(attempt("account-a", 100)).toBe(5);
    expect(attempt("account-b", 100)).toBe(0);
    expect(attempt("account-a", 5_000)).toBe(0);
  });

  it("giữ bộ nhớ hữu hạn mà vẫn duy trì giới hạn đã áp dụng", () => {
    const attempt = createAuthRateLimiter(1, 5_000, 2);
    expect(attempt("account-a", 0)).toBe(0);
    expect(attempt("account-b", 100)).toBe(0);
    expect(attempt("account-c", 200)).toBe(5);
    expect(attempt("account-a", 300)).toBe(5);
  });

  it("dùng địa chỉ socket khi kết nối không đến từ proxy được cấu hình", () => {
    const trusted = parseTrustedAuthProxies("192.0.2.10");
    expect(authClientIp("::ffff:192.0.2.20", "192.0.2.30", trusted)).toBe("192.0.2.20");
  });

  it("đọc chuỗi proxy đáng tin cậy từ phải sang trái", () => {
    const trusted = parseTrustedAuthProxies("192.0.2.10, 192.0.2.11");
    expect(authClientIp("192.0.2.10", "192.0.2.30, 192.0.2.20, 192.0.2.11", trusted)).toBe("192.0.2.20");
  });

  it("gộp địa chỉ IPv6 trong cùng một mạng /64", () => {
    expect(authIpBucket("2001:db8:2:1::3")).toBe(authIpBucket("2001:db8:2:1:5:6:7:8"));
    expect(authIpBucket("2001:db8:2:1::3")).not.toBe(authIpBucket("2001:db8:2:2::3"));
  });
});
