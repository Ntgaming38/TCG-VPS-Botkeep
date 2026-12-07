import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

function readClientFile(path: string): string {
  return readFileSync(new URL(`../client/src/${path}`, import.meta.url), "utf8");
}

const css = readClientFile("index.css");
const layout = readClientFile("components/DashboardLayout.tsx");
const tabBar = readClientFile("components/MobileTabBar.tsx");
const tabBarStyles = readClientFile("styles/lucian-khung-app.css");
const support = readClientFile("components/SupportFloatingButton.tsx");

function lineWith(source: string, marker: string): string {
  return source.split("\n").find((line) => line.includes(marker)) ?? "";
}

describe("Facebook-style frame: flat top bar, floating pill tab bar", () => {
  it("topbar is a flat docked strip: hairline border, solid background, no shadow or blur", () => {
    const barLine = lineWith(layout, "app-topbar sticky top-0 z-40");
    expect(barLine).toContain("border-b");
    expect(barLine).toContain("bg-background");
    expect(barLine).not.toContain("shadow-");
    expect(barLine).not.toContain("backdrop-blur");
    expect(layout).not.toContain("app-topbar-wrap");
  });

  it("topbar buttons are bare icons and the title is a bold brand wordmark", () => {
    expect(layout).not.toContain("bg-sidebar-accent/15");
    expect(layout).toContain("text-[22px] font-extrabold tracking-tight text-primary");
  });

  it("tab bar host stays fixed to the bottom edge while the capsule floats inside it", () => {
    expect(tabBar).toContain("mobile-tabbar fixed inset-x-0 bottom-0");
    expect(tabBar).not.toContain("border-t");
    expect(tabBarStyles).toContain("border-radius: 999px");
    expect(tabBarStyles).toContain("left: 10px");
    expect(tabBarStyles).toContain("right: 10px");
  });

  it("no frosted band or other overlay strip is left behind either bar", () => {
    expect(layout).not.toContain("mobile-tabbar-band");
  });

  it("topbar content clears the status bar by the safe area plus a breathing gap", () => {
    expect(css).toContain("padding-top: calc(env(safe-area-inset-top, 0px) + 0.625rem)");
  });

  it("standalone (home-screen) mode floors the top inset at the Dynamic Island status height", () => {
    expect(css).toContain("@media (display-mode: standalone)");
    expect(css).toContain("padding-top: calc(max(env(safe-area-inset-top, 0px), 59px) + 0.625rem)");
  });

  it("bar padding respects the notch safe areas, and the tab bar clears the home indicator", () => {
    expect(css).toContain(".app-topbar {");
    expect(css).toContain(".mobile-tabbar {");
    expect(css).toContain("max(1rem, env(safe-area-inset-left, 0px))");
    expect(css).toContain("max(0.5rem, env(safe-area-inset-left, 0px))");
    expect(css).toContain("--mobile-tabbar-body-height: 56px");
    expect(css).toContain("--mobile-tabbar-bottom-padding: calc(env(safe-area-inset-bottom, 0px) + 10px)");
    expect(css).toContain("padding-bottom: var(--mobile-tabbar-bottom-padding)");
  });

  it("keeps the support button above the floating capsule whenever the bar is mounted", () => {
    expect(support).toContain('className="support-floating fixed');
    expect(css).toMatch(/\.support-floating \{\s*bottom: calc\(env\(safe-area-inset-bottom, 0px\) \+ 1rem\)/);
    expect(css).toMatch(/#root:has\(\.mobile-tabbar\) \.support-floating \{\s*bottom: calc\(var\(--mobile-tabbar-body-height\) \+ var\(--mobile-tabbar-bottom-padding\) \+ 1rem\)/);
    expect(tabBarStyles).toContain("height: calc(var(--mobile-tabbar-body-height) + var(--mobile-tabbar-bottom-padding))");
    expect(tabBarStyles).toContain("top: calc((var(--mobile-tabbar-body-height) - 40px) / 2)");
  });

  it("topbar horizontal padding grows to match the desktop content padding", () => {
    expect(css).toContain("padding-left: 1.5rem");
    expect(layout).toContain('"pb-4 md:p-6"');
  });

  it("page can never be stretched sideways past the phone frame", () => {
    expect(css).toContain("overflow-x: clip");
  });
});
