import { androidpublisher, auth } from "@googleapis/androidpublisher";
import { query } from "../db.js";
import { config } from "../config.js";
import { HttpError } from "../lib/http.js";

/** Google Play subscription for the ₹999 plan, offered next to Razorpay under Google's user choice billing in India. */
export const PLAY_PLAN_CODE = "starter";

export interface PlayPurchase { state: string; productId: string; expiry: string | null; accountId: string | null; acknowledged: boolean; test: boolean }
export interface PlayApi {
  get(token: string): Promise<PlayPurchase>;
  acknowledge(productId: string, token: string): Promise<void>;
}

/** Real Google Play Developer API, using the service account in GOOGLE_PLAY_SERVICE_ACCOUNT_JSON. */
export function googlePlayApi(): PlayApi {
  let client: ReturnType<typeof androidpublisher> | null = null;
  const api = () => {
    if (!config.play.serviceAccountJson) throw new HttpError(503, "Google Play payments are not set up on the server yet");
    if (!client) {
      const credentials = JSON.parse(config.play.serviceAccountJson);
      client = androidpublisher({ version: "v3", auth: new auth.GoogleAuth({ credentials, scopes: ["https://www.googleapis.com/auth/androidpublisher"] }) });
    }
    return client;
  };
  return {
    async get(token) {
      const { data } = await api().purchases.subscriptionsv2.get({ packageName: config.play.packageName, token });
      const item = data.lineItems?.[0];
      return {
        state: data.subscriptionState ?? "SUBSCRIPTION_STATE_UNSPECIFIED", productId: item?.productId ?? "", expiry: item?.expiryTime ?? null,
        accountId: data.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null,
        acknowledged: data.acknowledgementState === "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED", test: !!data.testPurchase,
      };
    },
    async acknowledge(productId, token) {
      await api().purchases.subscriptions.acknowledge({ packageName: config.play.packageName, subscriptionId: productId, token, requestBody: {} });
    },
  };
}

/** Play subscription state -> our status. */
const STATUS: Record<string, string> = {
  SUBSCRIPTION_STATE_ACTIVE: "active", SUBSCRIPTION_STATE_IN_GRACE_PERIOD: "past_due", SUBSCRIPTION_STATE_ON_HOLD: "past_due",
  SUBSCRIPTION_STATE_PAUSED: "paused", SUBSCRIPTION_STATE_CANCELED: "active", SUBSCRIPTION_STATE_EXPIRED: "expired",
  SUBSCRIPTION_STATE_PENDING: "pending_payment", SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: "cancelled",
};

/** Saves Google's view of a purchase on our row. A cancelled plan stays usable until it expires. */
async function save(clientId: string, token: string, p: PlayPurchase) {
  let status = STATUS[p.state] ?? "pending_payment";
  if (p.state === "SUBSCRIPTION_STATE_CANCELED" && p.expiry && new Date(p.expiry) < new Date()) status = "expired";
  const { rows } = await query(
    `INSERT INTO subscriptions(client_id, plan_code, billing_cycle, status, provider, play_purchase_token, play_product_id, current_period_end, cancel_at_period_end, mode, amount_inr)
     VALUES ($1,$2,'monthly',$3,'google_play',$4,$5,$6,$7,$8,999)
     ON CONFLICT (play_purchase_token) DO UPDATE SET status=EXCLUDED.status, current_period_end=EXCLUDED.current_period_end,
       cancel_at_period_end=EXCLUDED.cancel_at_period_end, updated_at=now()
     RETURNING status`,
    [clientId, PLAY_PLAN_CODE, status, token, p.productId, p.expiry, p.state === "SUBSCRIPTION_STATE_CANCELED", p.test ? "test" : "live"]);
  return rows[0].status as string;
}

/**
 * Checks a purchase the app reports with Google, then records it.
 * The purchase must be for our product and tagged with this user's id, so a token can't be reused by someone else.
 */
export async function verifyPlayPurchase(play: PlayApi, user: { id: string; clientId: string }, productId: string, token: string) {
  if (productId !== config.play.productId) throw new HttpError(400, "Unknown product");
  const p = await play.get(token);
  if (p.productId !== productId) throw new HttpError(400, "Purchase is for a different product");
  if (p.accountId && p.accountId !== user.id) throw new HttpError(403, "This purchase belongs to another account");
  const taken = await query("SELECT client_id FROM subscriptions WHERE play_purchase_token=$1", [token]);
  if (taken.rows[0] && taken.rows[0].client_id !== user.clientId) throw new HttpError(403, "This purchase belongs to another account");
  const status = await save(user.clientId, token, p);
  // Unacknowledged purchases are refunded by Google after 3 days.
  if (["active", "past_due"].includes(status) && !p.acknowledged) await play.acknowledge(productId, token);
  return status;
}

/** Real-time developer notification: refresh the purchase it names. Unknown tokens are ignored. */
export async function refreshPlayPurchase(play: PlayApi, token: string) {
  const { rows } = await query("SELECT client_id FROM subscriptions WHERE play_purchase_token=$1", [token]);
  if (!rows[0]) return null;
  return save(rows[0].client_id, token, await play.get(token));
}
