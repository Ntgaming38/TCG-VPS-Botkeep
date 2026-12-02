import { eq } from "drizzle-orm";
import { trashAutoCleanupSettings } from "../drizzle/schema";
import { getDb } from "./db";
import { emptyTrashItemsBefore, getTrashAutoCleanupSettingsByTask, recordTrashAutoCleanupRun } from "./trashDb";

export function getTrashAutoCleanupCutoff(retentionDays: number, now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - retentionDays);
  return cutoff;
}

export async function runTrashAutoCleanup(taskUid: string) {
  if (taskUid === "selfhost-cron") {
    const db = await getDb();
    if (!db) throw new Error("Database not available");
    const enabled = await db.select().from(trashAutoCleanupSettings).where(eq(trashAutoCleanupSettings.isEnabled, 1));
    let purgedCount = 0;
    const failures: number[] = [];
    for (const settings of enabled) {
      try { purgedCount += (await cleanAccount(settings)).purgedCount; }
      catch { failures.push(settings.id); }
    }
    if (failures.length) throw new Error(`Không dọn được các cấu hình: ${failures.join(", ")}`);
    return { skipped: null, purgedCount };
  }
  const settings = await getTrashAutoCleanupSettingsByTask(taskUid);
  if (!settings) return { skipped: "orphan" as const, purgedCount: 0 };
  if (!settings.isEnabled) {
    await recordTrashAutoCleanupRun(settings.id, { status: "skipped", summary: "Tự động dọn đang tắt." });
    return { skipped: "disabled" as const, purgedCount: 0 };
  }

  return cleanAccount(settings);
}

async function cleanAccount(settings: typeof trashAutoCleanupSettings.$inferSelect) {
  try {
    const result = await emptyTrashItemsBefore(settings.userId, getTrashAutoCleanupCutoff(settings.retentionDays));
    await recordTrashAutoCleanupRun(settings.id, { status: "success", summary: `Đã dọn ${result.purgedCount} mục quá ${settings.retentionDays} ngày.` });
    return { skipped: null, purgedCount: result.purgedCount, retentionDays: settings.retentionDays };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordTrashAutoCleanupRun(settings.id, { status: "failed", summary: message });
    throw error;
  }
}
