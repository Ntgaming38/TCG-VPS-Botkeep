import type { Express } from "express";
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import { getOwnedBackupArchive } from "../backupScheduler";
import { isOwnedBackupStorageKey, storageGetSignedUrl } from "../storage";
import { ENV } from "./env";
import { sdk } from "./sdk";

export function registerBackupDownload(app: Express) {
  app.get("/api/backups/:id/download", async (req, res) => {
    res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    const user = await sdk.authenticateRequest(req).catch(() => null);
    if (!user) return res.sendStatus(401);
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647) return res.sendStatus(404);

    try {
      const archive = await getOwnedBackupArchive(user.id, id);
      if (!archive || !isOwnedBackupStorageKey(archive.storageKey, user.id)) return res.sendStatus(404);

      let stream: Readable;
      if (archive.fileUrl === `/uploads/${archive.storageKey}`) {
        const root = await realpath(ENV.storageDir);
        const expected = path.join(root, archive.storageKey);
        const file = await realpath(expected);
        if (file !== expected || !(await stat(file)).isFile()) return res.sendStatus(404);
        stream = createReadStream(file);
      } else if (archive.fileUrl === `/manus-storage/${archive.storageKey}` && ENV.forgeApiUrl && ENV.forgeApiKey) {
        const signedUrl = await storageGetSignedUrl(archive.storageKey);
        const upstream = await fetch(signedUrl, { redirect: "error", signal: AbortSignal.timeout(30_000) });
        if (upstream.status === 404) return res.sendStatus(404);
        if (!upstream.ok || !upstream.body) return res.sendStatus(502);
        stream = Readable.fromWeb(upstream.body as ReadableStream<Uint8Array>);
      } else {
        return res.sendStatus(404);
      }

      res.attachment(path.basename(archive.fileName)).type("application/json");
      await pipeline(stream, res);
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
      if (!missing) console.error("[BackupDownload] Unable to serve archive", id);
      res.sendStatus(missing ? 404 : 500);
    }
  });
}
