import { useEffect } from "react";
import { router } from "expo-router";
import { useAuth } from "../lib/auth";
import { askOnce, onTokenChange, registerPhone, useOpenedNotification } from "../lib/push";

/**
 * Mounted for the whole app. As soon as a client signs in, paid or not, it asks once for notification
 * permission and saves this phone.
 */
export function PushRegistration() {
  const { user } = useAuth();
  const clientId = user?.role === "client" ? user.id : null;
  useEffect(() => {
    if (!clientId) return;
    // Failing here must not disturb the app: it tries again the next time the app opens.
    const warn = (e: unknown) => console.warn("notifications", e);
    askOnce(clientId).then(() => registerPhone()).catch(warn);
    return onTokenChange((changed) => { registerPhone(changed).catch(warn); });
  }, [clientId]);
  return null;
}

/** Mounted on the dashboard: opens the message list when a notification is tapped. */
export function OpenedNotification() {
  useOpenedNotification(() => router.push("/notifications"));
  return null;
}
