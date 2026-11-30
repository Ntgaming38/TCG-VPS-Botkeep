import type { Express, Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isOwnedBackupStorageKey, isPublicStorageKey } from "./storage";

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn(),
  getOwnedBackupArchive: vi.fn(),
}));
vi.mock("./_core/sdk", () => ({ sdk: { authenticateRequest: mocks.authenticateRequest } }));
vi.mock("./backupScheduler", () => ({ getOwnedBackupArchive: mocks.getOwnedBackupArchive }));

import { registerBackupDownload } from "./_core/backupDownload";

describe("private backup delivery", () => {
  beforeEach(() => vi.resetAllMocks());

  function setup() {
    const app = { get: vi.fn() };
    registerBackupDownload(app as unknown as Express);
    const route = app.get.mock.calls[0][1] as (req: Request, res: Response) => Promise<unknown>;
    const req = { params: { id: "41" } } as unknown as Request;
    const response = { set: vi.fn(), sendStatus: vi.fn() };
    return { response, download: () => route(req, response as unknown as Response) };
  }

  it("requires a session even for an existing archive", async () => {
    mocks.authenticateRequest.mockRejectedValue(new Error("no session"));
    const { response, download } = setup();
    await download();
    expect(response.sendStatus).toHaveBeenCalledWith(401);
    expect(mocks.getOwnedBackupArchive).not.toHaveBeenCalled();
  });

  it("looks up the archive in the session account and keeps the response out of caches", async () => {
    mocks.authenticateRequest.mockResolvedValue({ id: 7 });
    const { response, download } = setup();
    await download();
    expect(mocks.getOwnedBackupArchive).toHaveBeenCalledWith(7, 41);
    expect(response.set).toHaveBeenCalledWith(expect.objectContaining({ "Cache-Control": "private, no-store" }));
    expect(response.sendStatus).toHaveBeenCalledWith(404);
  });

  it("serves backup namespaces only through account-owned archive access", () => {
    for (const key of ["data-backups/7/backup.json", ".private-backups/7/backup.json"]) {
      expect(isPublicStorageKey(key)).toBe(false);
      expect(isOwnedBackupStorageKey(key, 7)).toBe(true);
      expect(isOwnedBackupStorageKey(key, 8)).toBe(false);
    }
    expect(isPublicStorageKey("products/7/card.jpg")).toBe(true);
  });
});
