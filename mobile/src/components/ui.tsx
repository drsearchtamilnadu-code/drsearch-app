import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { useTheme } from "../lib/theme";

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[s.card, { backgroundColor: t.card, borderColor: t.border }, style]}>{children}</View>;
}

export function Stat({ label, value, tone }: { label: string; value: string | number; tone?: "danger" | "success" | "warning" }) {
  const t = useTheme();
  return (
    <Card style={{ flex: 1, minWidth: "45%" }}>
      <Text style={{ color: tone ? t[tone] : t.text, fontSize: 26, fontWeight: "700" }}>{value}</Text>
      <Text style={{ color: t.muted, marginTop: 4 }}>{label}</Text>
    </Card>
  );
}

export function Button({ title, onPress, variant = "primary", disabled }: { title: string; onPress(): void; variant?: "primary" | "ghost"; disabled?: boolean }) {
  const t = useTheme();
  const primary = variant === "primary";
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => [s.btn, { backgroundColor: primary ? t.primary : "transparent", borderColor: t.primary, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }]}>
      <Text style={{ color: primary ? "#fff" : t.primary, fontWeight: "600" }}>{title}</Text>
    </Pressable>
  );
}

export function Stars({ n }: { n: number }) {
  const t = useTheme();
  return <Text style={{ color: n <= 2 ? t.danger : t.warning }}>{"★".repeat(n)}{"☆".repeat(5 - n)}</Text>;
}

export function MockBanner() {
  const t = useTheme();
  return (
    <View style={[s.banner, { backgroundColor: t.warning + "22", borderColor: t.warning }]}>
      <Text style={{ color: t.text, fontSize: 12 }}>Sample data: Google API access is pending approval. Nothing here is real Google data.</Text>
    </View>
  );
}

export function Loading() {
  const t = useTheme();
  return <View style={[s.center, { backgroundColor: t.bg }]}><ActivityIndicator color={t.primary} /></View>;
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ padding: 32, alignItems: "center" }}>
      <Text style={{ color: t.text, fontWeight: "600" }}>{title}</Text>
      {hint ? <Text style={{ color: t.muted, marginTop: 6, textAlign: "center" }}>{hint}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  btn: { borderRadius: 12, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 16, alignItems: "center" },
  banner: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
