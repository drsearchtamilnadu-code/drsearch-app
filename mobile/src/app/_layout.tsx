import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import { AnekTamil_400Regular } from "@expo-google-fonts/anek-tamil/400Regular";
import { AnekTamil_500Medium } from "@expo-google-fonts/anek-tamil/500Medium";
import { AnekTamil_600SemiBold } from "@expo-google-fonts/anek-tamil/600SemiBold";
import { AnekTamil_700Bold } from "@expo-google-fonts/anek-tamil/700Bold";
import { AnekTamil_800ExtraBold } from "@expo-google-fonts/anek-tamil/800ExtraBold";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState } from "react-native";
import { AuthProvider } from "../lib/auth";
import { BusinessProvider } from "../lib/business";
import { PushRegistration } from "../components/PushHandler";
import { warmUp } from "../lib/api";
import { FONT } from "../lib/theme";

export default function RootLayout() {
  // Start waking the server the moment the app opens or comes back to the front.
  useEffect(() => {
    warmUp();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") warmUp(); });
    return () => sub.remove();
  }, []);
  const [fonts, fontError] = useFonts([{ fontFamily: FONT, fontDefinitions: [
    { path: AnekTamil_400Regular, weight: 400 }, { path: AnekTamil_500Medium, weight: 500 }, { path: AnekTamil_600SemiBold, weight: 600 },
    { path: AnekTamil_700Bold, weight: 700 }, { path: AnekTamil_800ExtraBold, weight: 800 },
  ] }]);
  // The font ships inside the app, so this takes a moment at most. If it ever fails, the phone's own font is used.
  if (!fonts && !fontError) return null;
  return (
    <AuthProvider>
      <BusinessProvider>
        <PushRegistration />
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }} />
      </BusinessProvider>
    </AuthProvider>
  );
}
