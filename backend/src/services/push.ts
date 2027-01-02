import { query } from "../db.js";

/** Expo's push service (free). It passes messages to Google's Firebase, which delivers them to the phone. */
export interface PushMessage { to: string; title: string; body: string; channelId: string; priority: "high"; sound: "default"; data: Record<string, string> }
export interface PushResult { status: "ok" | "error"; id?: string; message?: string; details?: { error?: string } }
export interface PushApi {
  /** At most 100 messages. Results come back in the same order. */
  send(messages: PushMessage[]): Promise<PushResult[]>;
  /** Results by receipt ID. IDs that aren't ready yet are missing. */
  receipts(ids: string[]): Promise<Record<string, PushResult>>;
}

async function post(path: string, body: unknown): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://exp.host/--/api/v2/push/${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(20_000),
    });
    // Expo asks for a retry on "busy" answers only. A timeout is not retried: the messages may have gone out.
    if ((res.status === 429 || res.status >= 500) && attempt < 2) { await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt)); continue; }
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || !json.data) throw new Error(json.errors?.[0]?.message ?? `Expo push service answered ${res.status}`);
    return json.data;
  }
}
export const expoPushApi: PushApi = {
  send: (messages) => post("send", messages),
  receipts: (ids) => post("getReceipts", { ids }),
};

export const isExpoToken = (t: string) => /^Expo(nent)?PushToken\[[^\]\s]{10,200}\]$/.test(t);
/** Android notification channel. The app creates it under the same ID; a message to an unknown channel is not shown. */
export const CHANNEL = "updates";

const reason = (r: PushResult) => r.details?.error ?? r.message ?? "Unknown error";

/** Sends one saved notification to its phones and records how it went. */
export async function deliver(api: PushApi, n: { id: string; organization_id: string; client_id: string | null; title: string; body: string }) {
  const { rows } = await query<{ token: string }>(
    `SELECT d.token FROM push_devices d JOIN users u ON u.id=d.user_id
     WHERE u.organization_id=$1 AND u.role='client' AND u.status='active' AND ($2::uuid IS NULL OR EXISTS (SELECT 1 FROM client_members m WHERE m.user_id=u.id AND m.client_id=$2))`,
    [n.organization_id, n.client_id]);
  let sent = 0, failed = 0, error: string | null = null;
  for (let i = 0; i < rows.length; i += 100) {
    const tokens = rows.slice(i, i + 100).map((r) => r.token);
    let results: PushResult[];
    try {
      results = await api.send(tokens.map((to) => ({ to, title: n.title, body: n.body, channelId: CHANNEL, priority: "high", sound: "default", data: { notificationId: n.id } })));
    } catch (e: any) {
      console.error("push send", e);
      results = tokens.map(() => ({ status: "error", message: e.message }));
    }
    const ids: string[] = [], idTokens: string[] = [], gone: string[] = [];
    tokens.forEach((token, k) => {
      const r = results[k] ?? { status: "error" as const };
      if (r.status === "ok") { sent++; if (r.id) { ids.push(r.id); idTokens.push(token); } return; }
      failed++;
      error ??= reason(r);
      if (r.details?.error === "DeviceNotRegistered") gone.push(token);
    });
    if (gone.length) await query("DELETE FROM push_devices WHERE token = ANY($1)", [gone]);
    if (ids.length) await query(
      "INSERT INTO push_receipts(id, token, notification_id) SELECT x.id, x.token, $3 FROM unnest($1::text[], $2::text[]) AS x(id, token) ON CONFLICT DO NOTHING",
      [ids, idTokens, n.id]);
  }
  return (await query("UPDATE notifications SET devices=$2, sent=$3, failed=$4, error=$5, finished_at=now() WHERE id=$1 RETURNING *", [n.id, rows.length, sent, failed, error])).rows[0];
}

/**
 * Reads delivery results about 15 minutes after sending, as Expo recommends. Phones that removed the app are
 * forgotten, and messages Google refused are moved from "sent" to "failed".
 */
export async function checkReceipts(api: PushApi) {
  await query("DELETE FROM push_receipts WHERE created_at < now() - interval '24 hours'");
  const { rows } = await query<{ id: string; token: string; notification_id: string }>(
    "SELECT id, token, notification_id FROM push_receipts WHERE created_at < now() - interval '15 minutes' ORDER BY created_at LIMIT 1000");
  if (!rows.length) return;
  const results = await api.receipts(rows.map((r) => r.id));
  for (const row of rows) {
    const r = results[row.id];
    if (!r) continue;
    const removed = await query("DELETE FROM push_receipts WHERE id=$1", [row.id]);
    if (r.status === "ok" || !removed.rowCount) continue;
    if (r.details?.error === "DeviceNotRegistered") await query("DELETE FROM push_devices WHERE token=$1", [row.token]);
    await query("UPDATE notifications SET sent=GREATEST(sent-1,0), failed=failed+1, error=COALESCE(error,$2) WHERE id=$1", [row.notification_id, reason(r)]);
  }
}
