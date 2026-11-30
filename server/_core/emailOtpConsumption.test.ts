import { createHash } from "node:crypto";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getDb } = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("../db", () => ({ getDb }));
vi.mock("./env", () => ({ ENV: { emailCodeSecret: "test-seed" } }));

import { consumeEmailOtp, EmailOtpVerificationError } from "./emailOtp";

const email = "account@example.test";
const purpose = "password_reset";
const code = "123456";
const dialect = new MySqlDialect();
const challenge = {
  id: 7,
  codeHash: createHash("sha256").update(`test-seed:${email}:${purpose}:${code}`).digest("hex"),
  expiresAt: new Date(Date.now() + 60_000),
  attempts: 0,
};

const deleteWhere = vi.fn();
const updateWhere = vi.fn();
const updateSet = vi.fn(() => ({ where: updateWhere }));

beforeEach(() => {
  deleteWhere.mockReset();
  updateWhere.mockReset();
  updateSet.mockClear();
  getDb.mockReturnValue({
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [challenge] }) }) }),
    update: () => ({ set: updateSet }),
    delete: () => ({ where: deleteWhere }),
  });
});

describe("Xác nhận OTP đồng thời", () => {
  it("chỉ chấp nhận yêu cầu đã đánh dấu mã là đã dùng", async () => {
    deleteWhere.mockResolvedValueOnce([{ affectedRows: 1 }]).mockResolvedValueOnce([{ affectedRows: 0 }]);
    const outcomes = await Promise.allSettled([
      consumeEmailOtp(email, purpose, code),
      consumeEmailOtp(email, purpose, code),
    ]);
    expect(outcomes.map((result) => result.status)).toEqual(["fulfilled", "rejected"]);
    const { sql } = dialect.sqlToQuery(deleteWhere.mock.calls[0][0] as SQL);
    expect(sql).toContain("`email_auth_challenges`.`attempts` < ?");
    expect(sql).toContain("`email_auth_challenges`.`expiresAt` > CURRENT_TIMESTAMP");
  });

  it("dùng giá trị bộ đếm mới nhất trong cơ sở dữ liệu khi ghi nhận lần thử", async () => {
    updateWhere.mockResolvedValue([{ affectedRows: 1 }]);
    await expect(consumeEmailOtp(email, purpose, "654321")).rejects.toBeInstanceOf(EmailOtpVerificationError);
    expect(updateSet).toHaveBeenCalledOnce();
    const [{ attempts }] = updateSet.mock.calls[0] as unknown as [{ attempts: SQL }];
    expect(dialect.sqlToQuery(attempts).sql).toContain("`email_auth_challenges`.`attempts` + 1");
    expect(deleteWhere).not.toHaveBeenCalled();
  });
});
