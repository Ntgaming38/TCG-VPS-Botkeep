import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Regression guard for the 1.2.10 layout break (fixed in 1.2.11):
 * the Lucian #041 port put `position: relative` (and `display`) on the
 * `.u041` root rule in lucian-khung-app.css. That stylesheet is unlayered,
 * and unlayered CSS beats Tailwind's layered utilities, so it overrode the
 * MobileTabBar host's `fixed` + `md:hidden` classes. The tab bar became an
 * in-flow flex item of the sidebar wrapper and crushed the SidebarInset —
 * every page's content — to ~0 width (titles and stat labels wrapped one
 * word per line; the tab bar itself rendered at the top of the screen).
 *
 * The .u041 children are all absolutely positioned and anchor to the host's
 * own `fixed` positioning, so the root rule must never set position/display.
 */
function readClientFile(path: string): string {
  return readFileSync(new URL(`../client/src/${path}`, import.meta.url), "utf8");
}

function cssBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`));
  // Strip comments so prose explaining the rule cannot trip the assertions.
  return (match?.[1] ?? "").replace(/\/\*[\s\S]*?\*\//g, "");
}

describe("Mobile tab bar positioning guard", () => {
  const khungCss = readClientFile("styles/lucian-khung-app.css");
  const tabBar = readClientFile("components/MobileTabBar.tsx");

  it("tab bar host keeps Tailwind's fixed positioning classes", () => {
    expect(tabBar).toContain("mobile-tabbar fixed inset-x-0 bottom-0");
  });

  it(".u041 root rule sets no position (would override `fixed`)", () => {
    const block = cssBlock(khungCss, ".u041");
    expect(block).not.toBe("");
    expect(block).not.toMatch(/position\s*:/);
  });

  it(".u041 root rule sets no display (would override `md:hidden`)", () => {
    const block = cssBlock(khungCss, ".u041");
    expect(block).not.toMatch(/display\s*:/);
  });

  it(".lx-khung.u041 override sets no display either", () => {
    const block = cssBlock(khungCss, ".lx-khung.u041");
    expect(block).not.toBe("");
    expect(block).not.toMatch(/display\s*:/);
  });
});
