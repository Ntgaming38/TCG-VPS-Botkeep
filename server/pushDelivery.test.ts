import { randomBytes } from "node:crypto";
import { expect, it, vi } from "vitest";
import { sendPushToUser } from "./push";
import * as pushDb from "./pushDb";
import { base64UrlEncode, generateVapidKeys } from "./pushCrypto";

vi.mock("./pushDb", () => ({
  deletePushSubscriptionById: vi.fn(),
  getOrCreateVapidKeys: vi.fn(),
  listPushSubscriptions: vi.fn(),
}));

it("skips unsupported saved subscriptions and sends to approved providers with redirects disabled", async () => {
  const { publicKey: p256dh } = generateVapidKeys();
  const auth = base64UrlEncode(randomBytes(16));
  const approved = "https://fcm.googleapis.com/fcm/send/subscription";
  const subscription = { userId: 7, auth, p256dh, userAgent: null, updatedAt: new Date(), createdAt: new Date() };
  vi.mocked(pushDb.getOrCreateVapidKeys).mockResolvedValue(generateVapidKeys());
  vi.mocked(pushDb.listPushSubscriptions).mockResolvedValue([
    { ...subscription, id: 1, endpoint: "https://other-provider.example/subscription" },
    { ...subscription, id: 2, endpoint: approved },
  ]);
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));

  await expect(sendPushToUser(7, { title: "Test", body: "Notification" }, fetchMock))
    .resolves.toEqual({ attempted: 1, sent: 1, removed: 0 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith(approved, expect.objectContaining({
    method: "POST",
    redirect: "error",
    signal: expect.any(AbortSignal),
  }));
});
