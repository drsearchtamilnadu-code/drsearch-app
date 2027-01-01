import { query } from "../db.js";
import { getProvider } from "../google/index.js";
import { GoogleApiError } from "../google/provider.js";
import { decrypt, encrypt } from "../lib/crypto.js";
import { HttpError } from "../lib/http.js";
import { audit } from "../lib/audit.js";

type AccountStatus = "connected" | "authorization_expired" | "permission_revoked" | "api_error";

async function setStatus(googleAccountId: string, status: AccountStatus, detail?: string) {
  await query("UPDATE google_accounts SET status=$2, last_error=$3, status_changed_at=now() WHERE id=$1", [googleAccountId, status, detail ?? null]);
}

/** Store tokens for an account, encrypted. */
export async function saveTokens(googleAccountId: string, t: { accessToken: string; refreshToken?: string; expiresAt: Date }) {
  await query(
    `INSERT INTO oauth_tokens(google_account_id, refresh_token_enc, access_token_enc, expires_at) VALUES ($1,$2,$3,$4)
     ON CONFLICT (google_account_id) DO UPDATE SET refresh_token_enc=COALESCE($2, oauth_tokens.refresh_token_enc),
       access_token_enc=$3, expires_at=$4, updated_at=now()`,
    [googleAccountId, t.refreshToken ? encrypt(t.refreshToken) : null, encrypt(t.accessToken), t.expiresAt]);
}

/**
 * Returns a valid access token, refreshing it when it expires within 2 minutes.
 * An invalid refresh token marks the account "authorization_expired" and is NOT retried.
 */
export async function getAccessToken(googleAccountId: string): Promise<string> {
  const { rows } = await query(
    `SELECT g.status, g.is_mock, t.refresh_token_enc, t.access_token_enc, t.expires_at
     FROM google_accounts g LEFT JOIN oauth_tokens t ON t.google_account_id=g.id WHERE g.id=$1`, [googleAccountId]);
  const a = rows[0];
  if (!a) throw new HttpError(404, "Google account not found");
  if (a.is_mock) return "mock-access";
  if (a.status === "authorization_expired" || a.status === "permission_revoked")
    throw new HttpError(409, "Google authorization has ended. Please reconnect Google.");
  if (!a.refresh_token_enc) throw new HttpError(409, "Google authorization missing. Please reconnect Google.");
  if (a.access_token_enc && a.expires_at && new Date(a.expires_at).getTime() > Date.now() + 120_000) return decrypt(a.access_token_enc);
  try {
    const t = await getProvider().refreshAccessToken(decrypt(a.refresh_token_enc));
    await saveTokens(googleAccountId, t);
    if (a.status !== "connected") await setStatus(googleAccountId, "connected");
    return t.accessToken;
  } catch (e) {
    if (e instanceof GoogleApiError && e.isExpiredGrant) {
      await setStatus(googleAccountId, "authorization_expired", "Refresh token rejected by Google");
      await audit(null, "google_authorization_expired", "google_account", googleAccountId);
      throw new HttpError(409, "Google authorization has expired. Please reconnect Google.");
    }
    throw e;
  }
}

/**
 * Runs a Google call with a fresh token. Maps failures to account statuses:
 * 401 -> one forced refresh, then authorization_expired; 403 -> permission_revoked; others -> api_error.
 * Temporary errors (429/5xx) are retried with exponential backoff, at most 3 tries.
 */
export async function withGoogle<T>(googleAccountId: string, fn: (token: string) => Promise<T>, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<T> {
  let forcedRefresh = false;
  for (let attempt = 0; ; attempt++) {
    const token = await getAccessToken(googleAccountId);
    try {
      return await fn(token);
    } catch (e) {
      if (!(e instanceof GoogleApiError)) throw e;
      if (e.isUnauthorized && !forcedRefresh) {
        forcedRefresh = true;
        await query("UPDATE oauth_tokens SET expires_at=now() WHERE google_account_id=$1", [googleAccountId]);
        continue;
      }
      if (e.isUnauthorized) {
        await setStatus(googleAccountId, "authorization_expired", e.body.slice(0, 500));
        throw new HttpError(409, "Google authorization has expired. Please reconnect Google.");
      }
      if (e.isApiDisabled) {
        await setStatus(googleAccountId, "api_error", e.body.slice(0, 500));
        throw new HttpError(502, "A Google API is not switched on for DR.SEARCH yet. It has been logged for the admin.");
      }
      if (e.isPermissionDenied) {
        await setStatus(googleAccountId, "permission_revoked", e.body.slice(0, 500));
        await audit(null, "google_permission_revoked", "google_account", googleAccountId);
        throw new HttpError(409, "Google access to this business was removed. Please reconnect Google.");
      }
      if (e.isRetryable && attempt < 2) { await sleep(500 * 2 ** attempt); continue; }
      await setStatus(googleAccountId, "api_error", e.body.slice(0, 500));
      throw new HttpError(502, "Google API error. It has been logged for the admin.");
    }
  }
}
