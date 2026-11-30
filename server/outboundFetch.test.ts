import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAllowedResource, readBoundedResponse } from "./outboundFetch";
import { isSupportedPushEndpoint } from "./pushEndpoint";

afterEach(() => vi.unstubAllGlobals());

describe("approved outbound resources", () => {
  const allowed = (url: URL) => url.protocol === "https:" && url.hostname === "publisher.example";
  const requestOptions = { headers: {}, signal: new AbortController().signal };

  it("follows a relative redirect within the same approved publisher", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "/new" } }))
      .mockResolvedValueOnce(new Response("content"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await fetchAllowedResource("https://publisher.example/original", allowed, requestOptions);

    expect(await response.text()).toBe("content");
    expect(fetchMock.mock.calls.map(([url, init]) => [url.pathname, init.redirect])).toEqual([
      ["/original", "manual"],
      ["/new", "manual"],
    ]);
  });

  it("declines redirects to other publishers before making another request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, {
      status: 302, headers: { location: "https://second-publisher.example/article" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchAllowedResource("https://publisher.example/article", allowed, requestOptions))
      .rejects.toThrow("Đích kết nối");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("bounded outbound bodies", () => {
  const makeResponse = () => {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Buffer.from("abc"));
        controller.enqueue(Buffer.from("def"));
      },
      cancel,
    });
    return { response: new Response(body), cancel };
  };

  it("cancels a stream when a binary response exceeds the limit", async () => {
    const { response, cancel } = makeResponse();
    await expect(readBoundedResponse(response, 4)).rejects.toThrow("giới hạn");
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("keeps only the permitted text prefix and cancels the remaining stream", async () => {
    const { response, cancel } = makeResponse();
    expect((await readBoundedResponse(response, 4, "truncate")).toString()).toBe("abcd");
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

describe("Web Push endpoints", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/subscription",
    "https://updates.push.services.mozilla.com/wpush/v2/subscription",
    "https://web.push.apple.com/Vv123",
    "https://wns2-sg2p.notify.windows.com/w/?subscription",
  ])("accepts provider subscriptions for %s", (endpoint) => {
    expect(isSupportedPushEndpoint(endpoint)).toBe(true);
  });

  it("requires a subscription on an approved service over HTTPS", () => {
    expect(isSupportedPushEndpoint("https://example.org/subscription")).toBe(false);
    expect(isSupportedPushEndpoint("http://fcm.googleapis.com/fcm/send/subscription")).toBe(false);
    expect(isSupportedPushEndpoint("https://fcm.googleapis.com:8443/fcm/send/subscription")).toBe(false);
  });
});
