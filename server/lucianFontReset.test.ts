import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

/**
 * The lucian .ux form reset (`font: inherit`) used to carry specificity
 * 0-2-1 (`.lx-<page> .ux :is(button, …)`), silently beating component
 * font-size rules at 0-2-0 and 0-1-0 — buttons across the app rendered
 * at the inherited 16px instead of their designed sizes (Chyusen action
 * buttons fixed in 1.2.13; Dashboard, Products, ChyusenHistory, Sales
 * and Settings found in the 2026-12-07 audit). Since 1.2.22 the reset
 * is wrapped in :where() (specificity 0-1-0) in every lucian file, so
 * component rules win again. This test locks that in.
 */
const stylesDir = new URL("../client/src/styles/", import.meta.url);
const lucianFiles = readdirSync(stylesDir).filter(
  (name) => name.startsWith("lucian-") && name.endsWith(".css"),
);

function readStyle(name: string): string {
  return readFileSync(new URL(name, stylesDir), "utf8");
}

describe("lucian .ux form reset cannot inflate button font sizes", () => {
  it("every lucian stylesheet demotes the reset with :where()", () => {
    const withReset = lucianFiles.filter((name) =>
      readStyle(name).includes(":is(button, input, textarea, select)"),
    );
    expect(withReset.length).toBeGreaterThan(0);
    for (const name of withReset) {
      const css = readStyle(name);
      expect(css, name).toMatch(/:where\(\.ux :is\(button, input, textarea, select\)\)/);
      // The old high-specificity form must not come back (comments aside,
      // a bare `.ux :is(button` outside :where( is the bug).
      const bare = css
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .match(/(?<!:where\()\.ux :is\(button, input, textarea, select\)/g);
      expect(bare, name).toBeNull();
    }
  });

  it("Products filter tabs match the approved Chyusen filter size", () => {
    const css = readStyle("lucian-san-pham.css");
    const tab = css.match(/\.lx-san-pham \.u039-tab \{([^}]*)\}/);
    expect(tab).not.toBeNull();
    expect(tab![1]).toMatch(/height:\s*32px/);
    expect(tab![1]).toMatch(/font-size:\s*11px/);
    const bar = css.match(/\.lx-san-pham \.u039-tabs \{([^}]*)\}/);
    expect(bar).not.toBeNull();
    expect(bar![1]).toMatch(/padding:\s*4px/);
  });
});
