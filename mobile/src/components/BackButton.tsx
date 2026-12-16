import { Pressable } from "react-native";
import { router, type Href } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "../lib/theme";

export function BackButton({ to }: { to: Href }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => router.navigate(to)} accessibilityRole="button" accessibilityLabel="Back" style={{ paddingHorizontal: 16 }}>
      <Ionicons name="arrow-back" size={24} color={t.onNav} />
    </Pressable>
  );
}
