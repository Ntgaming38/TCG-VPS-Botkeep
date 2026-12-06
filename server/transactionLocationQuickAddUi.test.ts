import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("địa điểm giao dịch tự thêm", () => {
  it("cho phép lưu và chọn lại cửa hàng mới trong Mua Hàng", () => {
    const source = readFileSync(join(process.cwd(), "client/src/pages/Purchases.tsx"), "utf8");
    expect(source).toContain("ADD_PURCHASE_SHOP_VALUE");
    expect(source).toContain("trpc.shops.list.useQuery()");
    expect(source).toContain("savePurchaseShop.mutate");
    expect(source).toContain("+ Thêm cửa hàng");
    expect(source).toContain("trpc.shops.recent.useQuery()");
    expect(source).toContain("updateSavedPurchaseShop.mutate");
    expect(source).toContain("deleteSavedPurchaseShop.mutate");
    expect(source).toContain("Cửa hàng tự thêm");
    expect(source).toContain("Dùng gần đây");
    expect(source).toContain("setSavedPurchaseShopPinned.mutate");
    expect(source).toContain("Ghim & tần suất cửa hàng");
    expect(source).toContain("useCount");
  });

  it("cho phép lưu và chọn lại nơi bán mới trong Bán Hàng", () => {
    const source = readFileSync(join(process.cwd(), "client/src/pages/Sales.tsx"), "utf8");
    expect(source).toContain("ADD_SALE_LOCATION_VALUE");
    expect(source).toContain("saveSaleLocation.mutate");
    expect(source).toContain("+ Thêm nơi bán");
    expect(source).toContain("trpc.saleLocations.recent.useQuery()");
    expect(source).toContain("updateSavedSaleLocation.mutate");
    expect(source).toContain("deleteSavedSaleLocation.mutate");
    expect(source).toContain("Quản lý nơi bán");
    expect(source).toContain("Dùng gần đây");
    expect(source).toContain("setSavedSaleLocationPinned.mutate");
    expect(source).toContain("useCount");
  });

  it("thu gọn quản lý nơi bán và căn phí theo chiều rộng màn hình", () => {
    const source = readFileSync(join(process.cwd(), "client/src/pages/Sales.tsx"), "utf8");
    const manager = source.match(/<Collapsible className=[\s\S]*?<\/Collapsible>/)?.[0];
    expect(manager).toContain("Quản lý nơi bán");
    expect(manager?.match(/saleLocations\.map/g)).toHaveLength(1);
    expect(manager).toContain('className="w-full truncate"');
    expect(source).toContain('className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3"');
  });

  it("đặt giá hòa vốn lên đầu bảng và kế tiếp là thực nhận cùng lãi", () => {
    const preview = readFileSync(join(process.cwd(), "client/src/components/SalePricingPreview.tsx"), "utf8");
    expect(preview).toMatch(/<dl[^>]*>[\s\S]*?Tổng giá bán hòa vốn<\/dt>[\s\S]*?\{rows\.map/);
    expect(preview).toMatch(/const rows = \[\s*\{ label: "Thực nhận dự kiến"[^}]*\},\s*\{ label: "Lãi dự kiến"/);
  });
});
