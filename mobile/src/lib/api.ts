import Constants from "expo-constants";

// The app only ever talks to the DR.SEARCH backend. No Google or Claude keys live in the app.
const BASE: string = (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ?? "http://10.0.2.2:4000";

import { demoApi } from "./demo";

let token: string | null = null;
let demo = false;
/** Public pages Google Play links to (served by our backend). */
export const LEGAL = { privacy: `${BASE}/privacy`, terms: `${BASE}/terms`, deleteAccount: `${BASE}/delete-account` };

export const setDemo = (on: boolean) => { demo = on; };
export const isDemo = () => demo;
export const setToken = (t: string | null) => { token = t; };

/**
 * Wakes the server early. The free host sleeps after about 15 minutes idle and needs up to a minute to start,
 * so the app pings it as soon as it opens: by the time the user has picked a Google account it is usually awake.
 */
let lastWarm = 0;
export function warmUp() {
  if (demo || Date.now() - lastWarm < 60_000) return;
  lastWarm = Date.now();
  fetch(`${BASE}/health`).catch(() => {});
}

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

export async function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (demo) return demoApi(init.method ?? "GET", path, init.body) as Promise<T>;
  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Something went wrong");
  return data as T;
}

export type Role = "super_admin" | "employee" | "client";
export interface User {
  id: string; email: string; fullName: string; role: Role; clientId: string | null;
  phone?: string | null;
  /** Signed in with Google (no password). */
  google?: boolean;
  /** Set for clients who signed up in the app: still to add a mobile number / start the plan. */
  needsProfile?: boolean; needsPlan?: boolean;
}
export interface Review {
  id: string; reviewer_name: string | null; star_rating: number; comment: string | null; review_time: string;
  reply_status: string; location_title: string; is_mock: boolean;
  latest_reply: { id: string; reply_text: string; status: string; needs_review_reason: string | null; published_at?: string | null } | null;
}
