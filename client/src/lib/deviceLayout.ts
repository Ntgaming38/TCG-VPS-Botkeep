export const DEVICE_LAYOUT_STORAGE_KEY = "tcg-device-layout";

export type DeviceLayout = "auto" | "phone" | "desktop";

export function parseDeviceLayout(value: string | null): DeviceLayout {
  return value === "phone" || value === "desktop" ? value : "auto";
}

export function resolveDeviceLayout(layout: DeviceLayout, isNarrowScreen: boolean) {
  const isMobile = layout === "phone" || (layout === "auto" && isNarrowScreen);
  // A pinned sidebar would squeeze the page on a narrow screen.
  return { isMobile, usesSheet: isMobile || isNarrowScreen };
}
