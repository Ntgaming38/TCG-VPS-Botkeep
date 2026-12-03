export type MarketplacePriceDecision = {
  shouldUpdate: boolean;
  marketPrice: string;
};

/** Giá SNKRDUNK luôn trả cho link pack mặc định — đây không phải giá thị trường thật của pack. */
export const SNKRDUNK_PACK_DEFAULT_PRICE_JPY = 1000;

/**
 * Đúng khi giá đồng bộ là giá mặc định của link pack SNKRDUNK.
 * Trường hợp này giá thị trường của pack phải để là 0 (không có giá thị trường),
 * chỉ khi giá khác ¥1,000 mới được ghi làm giá thị trường.
 */
export function isSnkrdunkPackDefaultPrice(productType: string | null | undefined, candidatePrice: unknown): boolean {
  return productType === "pack" && Number(candidatePrice) === SNKRDUNK_PACK_DEFAULT_PRICE_JPY;
}

/** Giá cũ luôn được giữ khi nguồn không trả về JPY dương, hữu hạn. */
export function resolveMarketplacePriceUpdate(previousPrice: string | number | null | undefined, candidatePrice: unknown): MarketplacePriceDecision {
  const previous = String(previousPrice ?? "0");
  const candidate = Number(candidatePrice);
  if (!Number.isFinite(candidate) || candidate <= 0) {
    return { shouldUpdate: false, marketPrice: previous };
  }
  return { shouldUpdate: true, marketPrice: String(candidate) };
}

export function marketplaceAutoSyncStatusLabel(status?: string | null): string {
  if (status === "success") return "Hoàn tất";
  if (status === "partial") return "Hoàn tất một phần";
  if (status === "failed") return "Không thể đồng bộ";
  return "Chưa chạy";
}
