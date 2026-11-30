const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 3;

export function hostMatchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith("." + domain);
}

export function isStandardWebUrl(url: URL): boolean {
  return (url.protocol === "https:" || url.protocol === "http:") &&
    !url.port && !url.username && !url.password;
}

/** Validate every destination before sending the request, including redirects. */
export async function fetchAllowedResource(
  source: string | URL,
  isAllowed: (url: URL) => boolean,
  options: { headers: HeadersInit; signal: AbortSignal },
): Promise<Response> {
  let url = new URL(source);
  for (let redirects = 0; ; redirects++) {
    if (!isStandardWebUrl(url) || !isAllowed(url)) {
      throw new Error("Đích kết nối không thuộc nguồn được hỗ trợ.");
    }
    const response = await fetch(url, { ...options, redirect: "manual" });
    if (!REDIRECT_STATUSES.has(response.status)) return response;

    await response.body?.cancel().catch(() => undefined);
    const location = response.headers.get("location");
    if (!location || redirects === MAX_REDIRECTS) {
      throw new Error("Nguồn chuyển hướng quá nhiều lần hoặc thiếu địa chỉ đích.");
    }
    url = new URL(location, url);
  }
}

/** Read at most the requested number of decoded bytes, cancelling surplus data. */
export async function readBoundedResponse(
  response: Response,
  maxBytes: number,
  overflow: "error" | "truncate" = "error",
): Promise<Buffer> {
  const sizeError = () => new Error("Dữ liệu nguồn vượt quá giới hạn cho phép.");
  if (overflow === "error" && Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw sizeError();
  }
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);

  let buffer = Buffer.alloc(0);
  let size = 0;
  let finished = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        return buffer.subarray(0, size);
      }
      const remaining = maxBytes - size;
      if (value.length > remaining && overflow === "error") throw sizeError();
      const chunk = value.subarray(0, remaining);
      const nextSize = size + chunk.length;
      if (nextSize > buffer.length) {
        const grown = Buffer.allocUnsafe(Math.min(maxBytes, Math.max(nextSize, 1024, buffer.length * 2)));
        buffer.copy(grown, 0, 0, size);
        buffer = grown;
      }
      buffer.set(chunk, size);
      size = nextSize;
      if (overflow === "truncate" && size === maxBytes) return buffer.subarray(0, size);
    }
  } finally {
    if (!finished) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
