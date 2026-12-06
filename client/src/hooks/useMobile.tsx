import { useSyncExternalStore } from "react";

const narrowViewport = "(width < 48rem)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(narrowViewport);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useIsMobile() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(narrowViewport).matches, () => false);
}
