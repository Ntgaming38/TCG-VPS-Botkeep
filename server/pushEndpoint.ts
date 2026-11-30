import { hostMatchesDomain, isStandardWebUrl } from "./outboundFetch";

const EXACT_PUSH_HOSTS = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "updates-push.services.mozilla.net",
]);

const PUSH_SERVICE_DOMAINS = ["push.apple.com", "notify.windows.com", "wns.windows.com"];

export function isSupportedPushEndpoint(endpoint: string): boolean {
  if (endpoint.length > 2048) return false;
  try {
    const url = new URL(endpoint);
    if (!isStandardWebUrl(url) || url.protocol !== "https:" || url.hash || url.pathname === "/") return false;
    return EXACT_PUSH_HOSTS.has(url.hostname) ||
      PUSH_SERVICE_DOMAINS.some((domain) => hostMatchesDomain(url.hostname, domain));
  } catch {
    return false;
  }
}
