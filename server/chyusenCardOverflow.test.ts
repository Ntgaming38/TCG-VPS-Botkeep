import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Regression guard for the Chyusen card blowout (fixed in 1.2.12):
 * the entries list is a CSS grid, and a grid item's automatic minimum
 * width is its min-content. Entry titles are long Japanese product names
 * rendered with `truncate` (white-space: nowrap), whose min-content is
 * the full one-line title — so without an explicit `min-width: 0` the
 * card grew to ~720px on a 375px phone, pushing the status badges off
 * the right edge of the screen and making the whole page scroll
 * sideways. `min-width: 0` on .ecard lets the grid item shrink to the
 * column width and the title's ellipsis truncation take over.
 */
function readClientFile(path: string): string {
  return readFileSync(new URL(`../client/src/${path}`, import.meta.url), "utf8");
}

describe("Chyusen entry card overflow guard", () => {
  const css = readClientFile("styles/lucian-chyusen.css").replace(/\/\*[\s\S]*?\*\//g, "");

  it(".ecard rule declares min-width: 0 so the grid item can shrink", () => {
    const match = css.match(/(?:^|\n)\.lx-chyusen \.ecard\s*\{([^}]*)\}/);
    expect(match).not.toBeNull();
    expect(match![1]).toMatch(/min-width:\s*0/);
  });
});

/**
 * Regression guard for the uneven action buttons (fixed in 1.2.13):
 * the .ux form reset (.lx-chyusen .ux :is(button, ...) { font: inherit },
 * specificity 0-2-1) beat the old .lx-chyusen .abtn rule (0-2-0), so
 * <button> actions rendered at the inherited 16px while the <a> action
 * kept the intended small size. The base .abtn rule must stay scoped
 * under .eactions (0-3-0) and the actions row must stay an even grid.
 */
describe("Chyusen action button uniformity guard", () => {
  const css = readClientFile("styles/lucian-chyusen.css").replace(/\/\*[\s\S]*?\*\//g, "");

  it("base .abtn rule is scoped under .eactions and declares the small font size", () => {
    const match = css.match(/(?:^|\n)\.lx-chyusen \.eactions \.abtn\s*\{([^}]*)\}/);
    expect(match).not.toBeNull();
    expect(match![1]).toMatch(/font-size:\s*10\.5px/);
    expect(match![1]).toMatch(/height:\s*23px/);
  });

  it("actions row is a 3-column grid so buttons come out even", () => {
    const match = css.match(/(?:^|\n)\.lx-chyusen \.eactions\s*\{([^}]*)\}/);
    expect(match).not.toBeNull();
    expect(match![1]).toMatch(/display:\s*grid/);
    expect(match![1]).toMatch(/grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*108px\)\)/);
  });

  it("status filter tab rule is scoped under .u039-tabs and declares the small size", () => {
    const match = css.match(/(?:^|\n)\.lx-chyusen \.u039-tabs \.u039-tab\s*\{([^}]*)\}/);
    expect(match).not.toBeNull();
    expect(match![1]).toMatch(/font-size:\s*11px/);
    expect(match![1]).toMatch(/height:\s*32px/);
  });
});
