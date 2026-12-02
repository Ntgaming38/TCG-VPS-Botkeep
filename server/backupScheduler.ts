import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { autoBackupSettings, backupArchives, backupRestoreHistory } from "../drizzle/schema";
import { getDb } from "./db";
import { createFullUserBackup } from "./backupData";
import { storagePut } from "./storage";

export type AutoBackupFrequency = "weekly" | "monthly";
export const AUTO_BACKUP_CRON: Record<AutoBackupFrequency, string> = {
  weekly: "0 0 3 * * 0",
  monthly: "0 0 3 1 * *",
};

const getFileName = () => `tcg-manager-tu-dong-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;

export async function getAutoBackupSettings(userId: number) {
  const database = await getDb();
  if (!database) return undefined;
  const [settings] = await database.select().from(autoBackupSettings).where(eq(autoBackupSettings.userId, userId)).limit(1);
  if (!settings) return undefined;
  const [archive] = await database.select({ createdAt: backupArchives.createdAt }).from(backupArchives)
    .where(and(eq(backupArchives.userId, userId), eq(backupArchives.source, "scheduled")))
    .orderBy(desc(backupArchives.createdAt)).limit(1);
  return { ...settings, lastSuccessAt: archive?.createdAt ?? (settings.lastRunStatus === "success" ? settings.lastRunAt : null) };
}

export async function getAutoBackupSettingsByTask(taskUid: string) {
  const database = await getDb();
  if (!database) return undefined;
  const [settings] = await database.select().from(autoBackupSettings).where(eq(autoBackupSettings.scheduleCronTaskUid, taskUid)).limit(1);
  return settings;
}

export async function saveAutoBackupSettings(userId: number, input: { frequency?: AutoBackupFrequency; isEnabled?: boolean }) {
  const database = await getDb();
  if (!database) throw new Error("Database not available");
  const current = await getAutoBackupSettings(userId);
  const frequency = input.frequency || current?.frequency || "weekly";
  const update = { frequency, cronExpression: AUTO_BACKUP_CRON[frequency], isEnabled: input.isEnabled === undefined ? current?.isEnabled ?? 0 : input.isEnabled ? 1 : 0 };
  if (current) await database.update(autoBackupSettings).set(update).where(eq(autoBackupSettings.id, current.id));
  else await database.insert(autoBackupSettings).values({ userId, ...update });
  return getAutoBackupSettings(userId);
}

export async function setAutoBackupTask(userId: number, taskUid: string) {
  const database = await getDb();
  if (!database) throw new Error("Database not available");
  const current = await getAutoBackupSettings(userId);
  if (current) await database.update(autoBackupSettings).set({ scheduleCronTaskUid: taskUid }).where(eq(autoBackupSettings.id, current.id));
  else await database.insert(autoBackupSettings).values({ userId, scheduleCronTaskUid: taskUid, isEnabled: 0, frequency: "weekly", cronExpression: AUTO_BACKUP_CRON.weekly });
  return getAutoBackupSettings(userId);
}

export async function listBackupArchives(userId: number, limit = 10) {
  const database = await getDb();
  if (!database) return [];
  const archives = await database.select({
    id: backupArchives.id,
    fileName: backupArchives.fileName,
    fileSize: backupArchives.fileSize,
    source: backupArchives.source,
    createdAt: backupArchives.createdAt,
  }).from(backupArchives).where(eq(backupArchives.userId, userId)).orderBy(desc(backupArchives.createdAt)).limit(limit);
  return archives.map((archive) => ({ ...archive, fileUrl: getBackupDownloadUrl(archive.id) }));
}

function getBackupDownloadUrl(archiveId: number) {
  return `/api/backups/${archiveId}/download`;
}

export async function getOwnedBackupArchive(userId: number, archiveId: number) {
  const database = await getDb();
  if (!database) throw new Error("Database not available");
  const [archive] = await database.select().from(backupArchives)
    .where(and(eq(backupArchives.userId, userId), eq(backupArchives.id, archiveId))).limit(1);
  return archive;
}

export async function listBackupRestoreHistory(userId: number, limit = 10) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(backupRestoreHistory).where(eq(backupRestoreHistory.userId, userId)).orderBy(desc(backupRestoreHistory.restoredAt)).limit(limit);
}

async function saveSnapshot(userId: number, source: "scheduled" | "manual" = "scheduled") {
  const database = await getDb();
  if (!database) throw new Error("Database not available");
  const payload = await createFullUserBackup(userId);
  const content = JSON.stringify(payload, null, 2);
  const fileName = getFileName();
  const fileSize = Buffer.byteLength(content, "utf8");
  const stored = await storagePut(`.private-backups/${userId}/${fileName}`, content, "application/json");
  const [inserted] = await database.insert(backupArchives).values({ userId, fileName, storageKey: stored.key, fileUrl: stored.url, fileSize, source });
  return { fileName, fileUrl: getBackupDownloadUrl(inserted.insertId), fileSize };
}

type BackupSettings = typeof autoBackupSettings.$inferSelect;
export function backupDue(settings: Pick<BackupSettings, "lastRunAt" | "lastRunStatus" | "frequency">, now = Date.now()) {
  if (!settings.lastRunAt) return true;
  const interval = settings.lastRunStatus === "failed" ? 15 * 60_000
    : settings.lastRunStatus === "running" ? 60 * 60_000
    : (settings.frequency === "monthly" ? 28 : 7) * 86_400_000;
  return now - settings.lastRunAt.getTime() >= interval;
}

async function runBackupForUser(settings: BackupSettings, database: NonNullable<Awaited<ReturnType<typeof getDb>>>) {
  const started = new Date(Math.floor(Date.now() / 1000) * 1000);
  const [claim] = await database.update(autoBackupSettings)
    .set({ lastRunAt: started, lastRunStatus: "running", lastRunSummary: null })
    .where(and(eq(autoBackupSettings.id, settings.id), eq(autoBackupSettings.isEnabled, 1),
      settings.lastRunAt ? eq(autoBackupSettings.lastRunAt, settings.lastRunAt) : isNull(autoBackupSettings.lastRunAt),
      settings.lastRunStatus ? eq(autoBackupSettings.lastRunStatus, settings.lastRunStatus) : isNull(autoBackupSettings.lastRunStatus)));
  if (!claim.affectedRows) return { status: "skipped" as const, summary: "Lịch đã được xử lý." };
  const owned = and(eq(autoBackupSettings.id, settings.id), eq(autoBackupSettings.lastRunAt, started), eq(autoBackupSettings.lastRunStatus, "running"));
  try {
    const snapshot = await saveSnapshot(settings.userId, "scheduled");
    const summary = `Đã tạo ${snapshot.fileName} (${Math.ceil(snapshot.fileSize / 1024)} KB).`;
    await database.update(autoBackupSettings).set({ lastRunAt: new Date(), lastRunStatus: "success", lastRunSummary: summary }).where(owned);
    return { status: "success" as const, summary };
  } catch (error) {
    const summary = error instanceof Error ? error.message.slice(0, 1000) : String(error).slice(0, 1000);
    await database.update(autoBackupSettings).set({ lastRunAt: new Date(), lastRunStatus: "failed", lastRunSummary: summary }).where(owned);
    throw error;
  }
}

export async function runScheduledAutoBackup(taskUid: string) {
  const database = await getDb();
  if (!database) throw new Error("Database not available");

  // Cron của VPS ("selfhost-cron") chạy cho mọi tài khoản đã bật sao lưu tự động.
  if (taskUid === "selfhost-cron") {
    const enabled = await database.select().from(autoBackupSettings).where(eq(autoBackupSettings.isEnabled, 1));
    if (!enabled.length) return { status: "skipped" as const, summary: "Chưa có tài khoản nào bật sao lưu tự động." };
    const now = Date.now();
    const dueSettings = enabled.filter(settings => backupDue(settings, now));
    if (!dueSettings.length) return { status: "skipped" as const, summary: "Chưa tới hạn sao lưu cho tài khoản nào." };
    let successCount = 0;
    let failedCount = 0;
    for (const settings of dueSettings) {
      try {
        await runBackupForUser(settings, database);
        successCount += 1;
      } catch {
        failedCount += 1;
      }
    }
    return { status: failedCount ? ("partial" as const) : ("success" as const), summary: `Sao lưu tự động: ${successCount} thành công, ${failedCount} thất bại.` };
  }

  const settings = await getAutoBackupSettingsByTask(taskUid);
  if (!settings) return { status: "skipped" as const, summary: "Không tìm thấy cấu hình sao lưu." };
  if (!settings.isEnabled) return { status: "skipped" as const, summary: "Sao lưu tự động đang tắt." };
  if (!backupDue(settings)) return { status: "skipped" as const, summary: "Chưa tới hạn sao lưu." };
  return runBackupForUser(settings, database);
}

export async function retryFailedBackups() {
  const database = await getDb();
  if (!database) return;
  const pending = await database.select().from(autoBackupSettings).where(and(
    eq(autoBackupSettings.isEnabled, 1), inArray(autoBackupSettings.lastRunStatus, ["failed", "running"])));
  for (const settings of pending) {
    if (!backupDue(settings)) continue;
    try { await runBackupForUser(settings, database); }
    catch (error) { console.error("[Backup retry]", settings.id, error); }
  }
}

export async function createManualStoredBackup(userId: number) {
  return saveSnapshot(userId, "manual");
}
