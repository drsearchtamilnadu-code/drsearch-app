import Constants from "expo-constants";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Alert } from "react-native";
import { router } from "expo-router";
import { api } from "./api";
import { openWhatsApp } from "../components/WhatsApp";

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

/** Google can stop a sign-in with "Access blocked" or a closed page. Explain it and offer help, because the client may already have paid. */
function connectProblem(detail?: string) {
  Alert.alert(
    "Google connection not finished",
    `${detail ? detail + "\n\n" : ""}If Google showed "Access blocked" or "This app isn't verified", our team can set up access for your Google account. Your plan stays active.`,
    [
      { text: "Try again later", style: "cancel" },
      { text: "Get help on WhatsApp", onPress: () => openWhatsApp("Hi DR.SEARCH AI, I paid for my plan but Google did not let me connect my Business Profile. Please help.") },
    ],
  );
}

/** Connect Google, then open the business list to choose from. Shows a help message when Google stops it. */
export async function connectAndChooseBusiness() {
  try {
    if (await connectGoogle()) router.push("/locations");
    else connectProblem();
  } catch (e: any) { connectProblem(e?.message); }
}

export const ACCOUNT_STATUS: Record<string, { label: string; tone: "success" | "attention" | "rating" }> = {
  connected: { label: "Connected", tone: "success" },
  authorization_expired: { label: "Authorization expired", tone: "attention" },
  permission_revoked: { label: "Permission revoked", tone: "attention" },
  api_error: { label: "API error", tone: "attention" },
};
