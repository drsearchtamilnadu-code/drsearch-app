import { useEffect } from "react";
import { router } from "expo-router";
import { onTokenChange, registerPhone, useOpenedNotification } from "../lib/push";

/** Mounted while a client is signed in: keeps this phone registered and opens the message list when one is tapped. */
export function PushHandler() {
  useEffect(() => {
    // Failing here must not disturb the app: it tries again the next time the app opens.
    const save = (changed?: Parameters<typeof registerPhone>[0]) => { registerPhone(changed).catch((e) => console.warn("notifications", e)); };
    save();
    return onTokenChange(save);
  }, []);
  useOpenedNotification(() => router.push("/notifications"));
  return null;
}
