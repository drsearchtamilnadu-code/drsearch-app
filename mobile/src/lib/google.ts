import Constants from "expo-constants";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { api } from "./api";

/** The test app has its own link scheme, so Google's page comes back to the app that opened it. */
const SCHEME = Constants.expoConfig?.extra?.variant === "staging" ? "drsearchtest" : "drsearch";

/** Starts the Google connection. Returns true when the user should now pick locations. */
export async function connectGoogle(): Promise<boolean> {
  const r = await api<{ mode: "mock" | "live"; authUrl?: string }>("/google/connect", { method: "POST", body: { scheme: SCHEME } });
  if (r.mode === "mock") return true;
  // Google's own consent page, in a secure browser tab. DR.SEARCH never sees the Google password.
  const res = await WebBrowser.openAuthSessionAsync(r.authUrl!, `${SCHEME}://google-connected`);
  if (res.type !== "success") return false;
  const err = Linking.parse(res.url).queryParams?.error;
  if (err) throw new Error(err === "access_denied" ? "Google access was not granted." : "Google did not complete the connection. Please try again.");
  return true;
}

export const ACCOUNT_STATUS: Record<string, { label: string; tone: "success" | "attention" | "rating" }> = {
  connected: { label: "Connected", tone: "success" },
  authorization_expired: { label: "Authorization expired", tone: "attention" },
  permission_revoked: { label: "Permission revoked", tone: "attention" },
  api_error: { label: "API error", tone: "attention" },
};
