import { readFileSync } from "node:fs";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

const css = postcss.parse(
  readFileSync("client/src/styles/shipping.css", "utf8")
);

function declarations(selector: string) {
  const properties = new Map<string, string>();
  css.walkRules(selector, rule => {
    rule.walkDecls(declaration => {
      properties.set(declaration.prop, declaration.value);
    });
  });
  return properties;
}

function luminance(hex: string) {
  expect(hex).toMatch(/^#(?:[\da-f]{3}|[\da-f]{6})$/i);
  const channels =
    hex.length === 4
      ? hex
          .slice(1)
          .split("")
          .map(digit => digit.repeat(2))
      : hex.slice(1).match(/../g)!;
  const [red, green, blue] = channels.map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

describe("Bộ lọc giao hàng", () => {
  it("gán cả màu chữ và màu nền cho nút đang chọn", () => {
    const selected = declarations(
      '.shipping-page .shipping-filter[aria-selected="true"]'
    );
    expect(selected.get("color")).toBe("var(--shipping-selected-ink)");
    expect(selected.get("background-color")).toBe(
      "var(--shipping-selected-bg)"
    );
    expect(
      declarations(".shipping-page .shipping-filter").get("transition-property")
    ).toBe("box-shadow");
  });

  it.each([".shipping-page", ".dark .shipping-page"])(
    "chữ trên nút đang chọn đủ tương phản trong %s",
    selector => {
      const tokens = declarations(selector);
      const foreground = luminance(tokens.get("--shipping-selected-ink") ?? "");
      const background = luminance(tokens.get("--shipping-selected-bg") ?? "");
      const ratio =
        (Math.max(foreground, background) + 0.05) /
        (Math.min(foreground, background) + 0.05);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  );
});
