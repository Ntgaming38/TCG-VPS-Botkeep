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
