import { describe, expect, it } from "vitest";
import { parseDeviceLayout, resolveDeviceLayout } from "../client/src/lib/deviceLayout";

describe("Bố cục điều hướng theo thiết bị", () => {
  it("khôi phục lựa chọn thủ công và dùng Tự động cho giá trị không hợp lệ", () => {
    expect(parseDeviceLayout("phone")).toBe("phone");
    expect(parseDeviceLayout("desktop")).toBe("desktop");
    expect(parseDeviceLayout("auto")).toBe("auto");
    expect(parseDeviceLayout("unknown")).toBe("auto");
    expect(parseDeviceLayout(null)).toBe("auto");
  });

  it("Tự động chọn giao diện theo chiều rộng hiện tại", () => {
    expect(resolveDeviceLayout("auto", true)).toEqual({ isMobile: true, usesSheet: true });
    expect(resolveDeviceLayout("auto", false)).toEqual({ isMobile: false, usesSheet: false });
  });

  it("Điện thoại giữ thanh tab dưới và menu phủ trên mọi chiều rộng", () => {
    expect(resolveDeviceLayout("phone", true)).toEqual({ isMobile: true, usesSheet: true });
    expect(resolveDeviceLayout("phone", false)).toEqual({ isMobile: true, usesSheet: true });
  });

  it("Máy tính dùng thanh bên và mở phủ khi màn hình hẹp", () => {
    expect(resolveDeviceLayout("desktop", true)).toEqual({ isMobile: false, usesSheet: true });
    expect(resolveDeviceLayout("desktop", false)).toEqual({ isMobile: false, usesSheet: false });
  });
});
