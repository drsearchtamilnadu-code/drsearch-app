import { Linking, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { radius, space, type, useTheme } from "../lib/theme";
import { SpringPressable } from "../lib/motion";

/** DR.SEARCH support on WhatsApp. WhatsApp's own green is used only for its logo, as WhatsApp's brand rules ask. */
const NUMBER = (Constants.expoConfig?.extra as { whatsapp?: string } | undefined)?.whatsapp ?? "919080886965";
export const WHATSAPP_GREEN = "#25D366";
export const whatsappDisplay = `+91 ${NUMBER.slice(2, 7)} ${NUMBER.slice(7)}`;

export function openWhatsApp(message = "Hi DR.SEARCH AI, I need help with my Business Profile app.") {
  const url = `https://wa.me/${NUMBER}?text=${encodeURIComponent(message)}`;
  Linking.openURL(url).catch(() => {});
}

/** Card: WhatsApp logo, title and number. */
export function WhatsAppCard({ title = "Chat with us on WhatsApp", subtitle, message }: { title?: string; subtitle?: string; message?: string }) {
  const t = useTheme();
  return (
    <SpringPressable onPress={() => openWhatsApp(message)} accessibilityRole="link" accessibilityLabel={`${title}, ${whatsappDisplay}`} scaleTo={0.97}
      style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: WHATSAPP_GREEN, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="logo-whatsapp" size={26} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[type.heading, { color: t.text }]}>{title}</Text>
        <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{subtitle ?? whatsappDisplay}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.muted} />
    </SpringPressable>
  );
}

/** Compact round WhatsApp button for headers. */
export function WhatsAppIconButton({ message }: { message?: string }) {
  return (
    <SpringPressable onPress={() => openWhatsApp(message)} accessibilityRole="link" accessibilityLabel={`Chat with DR.SEARCH AI on WhatsApp, ${whatsappDisplay}`} scaleTo={0.9} hitSlop={8}
      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: WHATSAPP_GREEN, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name="logo-whatsapp" size={24} color="#FFFFFF" />
    </SpringPressable>
  );
}
