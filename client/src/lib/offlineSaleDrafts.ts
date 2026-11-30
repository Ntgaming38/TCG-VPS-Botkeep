/**
 * Offline sale drafts. When a sale is submitted with no network, the exact
 * payload the form would have sent to sales.create is stored on the device
 * instead; once connectivity returns, the Bán Hàng page offers to sync each
 * draft verbatim (the server remains the source of truth for stock checks —
 * if the product sold out meanwhile, the sync fails and the draft stays).
 *
 * Pure logic with an injectable storage so it can be unit-tested in Node.
 */

import { browserStorage, type StorageAccess } from "./browserAccountData";

export interface OfflineSaleDraftPayload {
  productId: number;
  quantity: number;
  salePrice: number;
  platform?: string;
  saleLocation?: string | null;
  fee?: number;
  shippingFee?: number;
  otherCost?: number;
  note?: string;
  isDamaged?: boolean;
}

export interface OfflineSaleDraft {
  id: string;
  createdAt: number;
  /** Captured at save time so the draft list stays readable offline. */
  productName: string;
  payload: OfflineSaleDraftPayload;
}

function draftStorageKey(accountId: number): string {
  return `tcg-offline-sale-drafts:v2:${accountId}`;
}

export function listOfflineSaleDrafts(accountId: number, storage: StorageAccess | null = browserStorage("localStorage")): OfflineSaleDraft[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(draftStorageKey(accountId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineSaleDraft[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((draft) => draft && typeof draft.id === "string" && draft.payload && typeof draft.payload.productId === "number");
  } catch {
    return [];
  }
}

function persist(accountId: number, drafts: OfflineSaleDraft[], storage: StorageAccess | null): boolean {
  if (!storage) return false;
  try {
    storage.setItem(draftStorageKey(accountId), JSON.stringify(drafts));
    return true;
  } catch {
    return false;
  }
}

export function addOfflineSaleDraft(
  accountId: number,
  payload: OfflineSaleDraftPayload,
  productName: string,
  storage: StorageAccess | null = browserStorage("localStorage"),
  now: number = Date.now(),
  id: string = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `draft-${now}-${Math.random().toString(36).slice(2, 10)}`,
): OfflineSaleDraft | null {
  const draft: OfflineSaleDraft = { id, createdAt: now, productName, payload: { ...payload } };
  return persist(accountId, [...listOfflineSaleDrafts(accountId, storage), draft], storage) ? draft : null;
}

export function removeOfflineSaleDraft(accountId: number, id: string, storage: StorageAccess | null = browserStorage("localStorage")): void {
  const next = listOfflineSaleDrafts(accountId, storage).filter((draft) => draft.id !== id);
  persist(accountId, next, storage);
}

/** Gross amount of a draft (salePrice × quantity), before fees — display only. */
export function offlineSaleDraftGross(draft: OfflineSaleDraft): number {
  return (draft.payload.salePrice || 0) * (draft.payload.quantity || 0);
}
