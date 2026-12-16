import { config } from "../config.js";
import { MockProvider } from "./mockProvider.js";
import { GoogleProvider } from "./googleProvider.js";
import type { ApiStatus, GbpProvider } from "./provider.js";

export function getProvider(): GbpProvider {
  return config.gbpMode === "live" ? new GoogleProvider() : new MockProvider();
}

/** Platform-level status. Never reports "approved" unless an admin has recorded approval. */
export function platformApiStatus(approvalRecorded: boolean): ApiStatus {
  const g = config.google;
  if (!g.clientId || !g.clientSecret || !g.redirectUrl) return config.gbpMode === "mock" ? "not_configured" : "api_error";
  if (!approvalRecorded) return "approval_pending";
  return config.gbpMode === "live" ? "oauth_configured" : "api_approved";
}
