import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState } from "react-native";
import { AuthProvider } from "../lib/auth";
import { PushRegistration } from "../components/PushHandler";
import { warmUp } from "../lib/api";

export default function RootLayout() {
  // Start waking the server the moment the app opens or comes back to the front.
  useEffect(() => {
    warmUp();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") warmUp(); });
    return () => sub.remove();
  }, []);
  return (
    <AuthProvider>
      <PushRegistration />
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </AuthProvider>
  );
}
