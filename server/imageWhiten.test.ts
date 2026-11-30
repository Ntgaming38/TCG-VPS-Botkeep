import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { ENV } from "./_core/env";
import { whitenAndStoreImage } from "./imageWhiten";

vi.mock("./storage", () => ({
  storagePut: vi.fn(async (key: string) => ({ key, url: "/uploads/" + key })),
}));

describe("product image storage ownership", () => {
  const owner = { kind: "products", userId: 7, id: 42 } as const;

  it("loads current and legacy image keys for the owner and stores new images in the owner's directory", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "tcg-image-test-"));
    const actualStorage = ENV.storageDir;
    ENV.storageDir = root;
    try {
      const fixture = await sharp({
        create: { width: 24, height: 24, channels: 3, background: "#080808" },
      }).png().toBuffer();
      await mkdir(path.join(root, "products", "7"), { recursive: true });
      await writeFile(path.join(root, "products", "7", "source.png"), fixture);
      await writeFile(path.join(root, "products", "42-white_1234abcd.png"), fixture);

      for (const src of ["/uploads/products/7/source.png", "/uploads/products/42-white_1234abcd.png"]) {
        await expect(whitenAndStoreImage(src, owner)).resolves.toHaveProperty("key", "products/7/42-white.png");
      }
    } finally {
      ENV.storageDir = actualStorage;
      await rm(root, { recursive: true });
    }
  });

  it("declines image keys assigned to a different account or a different legacy product", async () => {
    await expect(whitenAndStoreImage("/uploads/products/8/source.png", owner)).rejects.toThrow("không thuộc");
    await expect(whitenAndStoreImage("/uploads/products/43-white_1234abcd.png", owner)).rejects.toThrow("không thuộc");
  });
});
