export type StorageAccess = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type EnumerableStorage = Pick<Storage, "length" | "key" | "removeItem">;

export const OFFLINE_SNAPSHOT_PREFIX = "tcg-offline-cache:v2:";
export const AI_HISTORY_PREFIX = "tcg-manager-ai-assistant-history:v2:";
export const ACTIVE_BROWSER_ACCOUNT_KEY = "tcg.active-browser-account";

export function browserStorage(kind: "localStorage" | "sessionStorage"): Storage | null {
  try {
    return typeof window !== "undefined" ? window[kind] : null;
  } catch {
    return null;
  }
}

function removeKey(storage: Pick<Storage, "removeItem"> | null, key: string) {
  try {
    storage?.removeItem(key);
  } catch {
    // Browser settings can disable storage.
  }
}

function removeKeysWithPrefix(storage: EnumerableStorage | null, prefix: string) {
  if (!storage) return;
  try {
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i);
      if (key?.startsWith(prefix)) storage.removeItem(key);
    }
  } catch {
    // Browser settings can disable storage.
  }
}

export function purgeLegacyBrowserAccountData(
  local: EnumerableStorage | null = browserStorage("localStorage"),
  session: Pick<Storage, "removeItem"> | null = browserStorage("sessionStorage"),
) {
  removeKey(local, "tcg.remember_login");
  removeKey(local, "manus-runtime-user-info");
  // These earlier entries have no reliable owner. Never assign them to whoever logs in next.
  removeKey(local, "tcg-offline-sale-drafts:v1");
  removeKeysWithPrefix(local, "tcg-offline-cache:v1:");
  removeKey(session, "tcg-manager-ai-assistant-history");
}

export function clearBrowserAccountCache(accountId: number) {
  removeKeysWithPrefix(browserStorage("localStorage"), `${OFFLINE_SNAPSHOT_PREFIX}${accountId}:`);
  removeKey(browserStorage("sessionStorage"), AI_HISTORY_PREFIX + accountId);
}

export function recordBrowserAccount(accountId: number) {
  const storage = browserStorage("localStorage");
  try {
    const next = String(accountId);
    if (storage?.getItem(ACTIVE_BROWSER_ACCOUNT_KEY) !== next) {
      storage?.setItem(ACTIVE_BROWSER_ACCOUNT_KEY, next);
    }
  } catch {
    // Cross-tab notifications are best-effort.
  }
}

export function announceBrowserSessionReset() {
  removeKey(browserStorage("localStorage"), ACTIVE_BROWSER_ACCOUNT_KEY);
}
