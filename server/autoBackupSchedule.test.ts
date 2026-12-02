import { describe, expect, it } from "vitest";
import { findExistingAutoBackupTask } from "../shared/autoBackupSchedule";

describe("auto backup schedule reuse", () => {
  it("reuses an existing per-user auto-backup task", () => {
    expect(findExistingAutoBackupTask([{ name: "other", taskUid: "other-task" }, { name: "auto-backup-1", taskUid: "existing-task" }], 1)).toBe("existing-task");
  });

  it("does not reuse a different user's task", () => {
    expect(findExistingAutoBackupTask([{ name: "auto-backup-2", taskUid: "other-task" }], 1)).toBeUndefined();
  });
});

import { backupDue } from "./backupScheduler";
it.each(["weekly", "monthly"] as const)("retries a failed %s backup after 15 minutes", frequency => {
  const lastRunAt = new Date("2026-12-02T00:00:00Z");
  const settings = { frequency, lastRunAt, lastRunStatus: "failed" };
  expect(backupDue(settings, +lastRunAt + 899_999)).toBe(false);
  expect(backupDue(settings, +lastRunAt + 900_000)).toBe(true);
  expect(backupDue({ ...settings, lastRunStatus: "success" }, +lastRunAt + 900_000)).toBe(false);
  expect(backupDue({ ...settings, lastRunStatus: "running" }, +lastRunAt + 900_000)).toBe(false);
});
