import { useEffect } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import * as Notifications from "expo-notifications";
import { api, isDemo } from "./api";

/** on: allowed. ask: Android will show its Allow prompt. blocked: only the phone's settings can turn it on. */
export type PushState = "on" | "ask" | "blocked" | "unavailable";

// Must match the server's channel ID: Android drops messages sent to a channel the app hasn't made.
const CHANNEL = "updates";
let token: string | null = null;
let deviceToken: string | null = null;

// Show messages that arrive while the app is open, too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const stateOf = (p: { granted: boolean; canAskAgain: boolean }): PushState => (p.granted ? "on" : p.canAskAgain ? "ask" : "blocked");
export async function pushState(): Promise<PushState> { return stateOf(await Notifications.getPermissionsAsync()); }

async function makeChannel() {
  // Android 13 and later shows the Allow prompt only once a channel exists.
  if (Platform.OS === "android") await Notifications.setNotificationChannelAsync(CHANNEL, { name: "Updates and offers", importance: Notifications.AndroidImportance.HIGH });
}

/** Shows Android's Allow prompt the first time a client is signed in on this phone. After that, only when they tap Allow. */
export async function askOnce(userId: string): Promise<void> {
  const key = `drsearch.askedNotifications.${userId}`;
  if (isDemo() || (await pushState()) !== "ask" || (await SecureStore.getItemAsync(key))) return;
  await makeChannel();
  await Notifications.requestPermissionsAsync();
  await SecureStore.setItemAsync(key, "1");
}

/** Asks for permission, then saves this phone. Throws if the phone was allowed but could not be saved. */
export async function allowNotifications(): Promise<PushState> {
  await makeChannel();
  const state = stateOf(await Notifications.requestPermissionsAsync());
  if (state === "on") await registerPhone();
  return state;
}

/** Tells the server which phone the signed-in client uses. Does nothing until notifications are allowed. */
export async function registerPhone(changed?: Notifications.DevicePushToken): Promise<void> {
  if (isDemo() || (await pushState()) !== "on") return;
  await makeChannel();
  const devicePushToken = changed ?? await Notifications.getDevicePushTokenAsync();
  deviceToken = devicePushToken.data;
  token = (await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId, devicePushToken })).data;
  await api("/push/register", { method: "POST", body: { token } });
}

/** On sign-out: stop this phone getting the account's messages. */
export async function forgetPhone(): Promise<void> {
  const t = token;
  token = null;
  if (t && !isDemo()) await api("/push/unregister", { method: "POST", body: { token: t } }).catch(() => {});
}

/**
 * Google sometimes gives the phone a new token, and the server needs it. Reading the token also fires this event,
 * so an unchanged one is ignored: otherwise registering would trigger itself forever.
 */
export function onTokenChange(save: (changed: Notifications.DevicePushToken) => void): () => void {
  const sub = Notifications.addPushTokenListener((t) => { if (t.data !== deviceToken) save(t); });
  return () => sub.remove();
}

/** Runs `open` when the person taps a notification, including the tap that started the app. */
export function useOpenedNotification(open: () => void) {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    Notifications.clearLastNotificationResponse();
    open();
  }, [response]); // eslint-disable-line react-hooks/exhaustive-deps
}
