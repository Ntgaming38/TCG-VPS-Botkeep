import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

it("keeps package, lockfile and latest patch notes on the same release", () => {
  const { version } = JSON.parse(read("../package.json"));
  const lock = JSON.parse(read("../package-lock.json"));
  expect(lock.version).toBe(version);
  expect(lock.packages[""].version).toBe(version);
  expect(read("../CHANGELOG.md").match(/^## (\d+\.\d+\.\d+) — \d{4}-\d{2}-\d{2}$/m)?.[1]).toBe(version);
});
