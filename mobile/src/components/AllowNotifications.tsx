import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform, Text, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { allowNotifications, pushState, type PushState } from "../lib/push";
import { space, type, useTheme } from "../lib/theme";
import { Button, Card, ErrorNotice, IconWell } from "./ui";

const HIDE = "drsearch.hideNotificationCard";

/** Offers to turn notifications on. Shows nothing once they are on. `dismissible` adds "Not now", which is remembered. */
export function AllowNotificationsCard({ dismissible }: { dismissible?: boolean }) {
  const t = useTheme();
  const [state, setState] = useState<PushState | null>(null);
  const [hidden, setHidden] = useState(!!dismissible);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const check = useCallback(() => { pushState().then(setState).catch(() => setState("unavailable")); }, []);
  useEffect(() => {
    check();
    if (dismissible && Platform.OS !== "web") SecureStore.getItemAsync(HIDE).then((v) => setHidden(!!v)).catch(() => {});
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") check(); }); // back from the phone's settings
    return () => sub.remove();
  }, [check, dismissible]);

  async function allow() {
    setBusy(true); setError("");
    try { setState(await allowNotifications()); }
    catch (e) { console.warn("notifications", e); setError("We couldn't turn on notifications. Please check your internet and try again."); }
    finally { setBusy(false); }
  }
  function notNow() {
    setHidden(true);
    SecureStore.setItemAsync(HIDE, "1").catch(() => {});
  }

  if (hidden || !state || state === "unavailable" || (state === "on" && !error)) return null;
  if (dismissible && state === "blocked") return null; // they said no: don't nag on Home, the Notifications screen explains
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.md }}>
        <IconWell name="notifications-outline" tone="primary" size={44} />
        <View style={{ flex: 1 }}>
          <Text style={[type.heading, { color: t.text }]}>{state === "blocked" ? "Notifications are off" : "Get updates on your phone"}</Text>
          <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>
            {state === "blocked" ? "Turn them on in your phone's settings to get news and offers from DR.SEARCH AI." : "News and offers from DR.SEARCH AI, even when the app is closed."}
          </Text>
        </View>
      </View>
      {error ? <ErrorNotice text={error} /> : null}
      <Button compact title={state === "blocked" ? "Open settings" : busy ? "Turning on…" : "Allow notifications"} disabled={busy} onPress={state === "blocked" ? () => Linking.openSettings() : allow} />
      {dismissible ? <Button compact variant="ghost" title="Not now" onPress={notNow} /> : null}
    </Card>
  );
}
