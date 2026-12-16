import { useState, type ReactNode } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewStyle } from "react-native";
import { radius, shadow, space, type, useTheme } from "../lib/theme";

export const logo = require("../../assets/logo.png");

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[s.card, shadow, { backgroundColor: t.card, borderColor: t.border }, style]}>{children}</View>;
}

type Tone = "primary" | "attention" | "rating" | "success";
const toneColor = (t: ReturnType<typeof useTheme>, tone?: Tone) =>
  tone === "attention" ? t.orange : tone === "rating" ? t.gold : tone === "success" ? t.success : t.primary;

/** KPI tile. Tone shows as an accent bar, so numbers keep full text contrast. */
export function Stat({ label, value, tone }: { label: string; value: string | number; tone?: Tone }) {
  const t = useTheme();
  return (
    <Card style={{ flex: 1, minWidth: "45%", paddingLeft: space.lg + 4 }}>
      <View style={[s.accent, { backgroundColor: toneColor(t, tone) }]} />
      <Text style={[type.display, { color: t.text }]}>{value}</Text>
      <Text style={[type.label, { color: t.muted, marginTop: space.xs }]}>{label}</Text>
    </Card>
  );
}

export function Badge({ label, tone }: { label: string; tone?: Tone }) {
  const t = useTheme();
  const c = toneColor(t, tone);
  return (
    <View style={[s.badge, { backgroundColor: t.tint(c), borderColor: c }]}>
      <Text style={[type.caption, { color: t.text }]}>{label}</Text>
    </View>
  );
}

export function Button({ title, onPress, variant = "primary", disabled }: { title: string; onPress(): void; variant?: "primary" | "secondary"; disabled?: boolean }) {
  const t = useTheme();
  const primary = variant === "primary";
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={({ pressed }) => [s.btn, {
        backgroundColor: primary ? t.primary : "transparent", borderColor: t.primary,
        opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }],
      }]}>
      <Text style={{ color: primary ? t.onPrimary : t.primary, fontSize: 18, fontWeight: "700" }}>{title}</Text>
    </Pressable>
  );
}

export function Stars({ n }: { n: number }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }} accessibilityLabel={`${n} out of 5 stars`}>
      <Text style={{ color: t.gold, fontSize: 16 }}>{"★".repeat(n)}<Text style={{ color: t.border }}>{"★".repeat(5 - n)}</Text></Text>
      <Text style={[type.label, { color: t.text }]}>{n}.0</Text>
    </View>
  );
}

export function Notice({ text, tone = "rating" }: { text: string; tone?: Tone }) {
  const t = useTheme();
  const c = toneColor(t, tone);
  return (
    <View style={[s.notice, { backgroundColor: t.tint(c), borderLeftColor: c }]}>
      <Text style={[type.caption, { color: t.text }]}>{text}</Text>
    </View>
  );
}

export const MockBanner = () => <Notice text="Sample data: Google API access is pending approval. Nothing here is real Google data." />;
export const ErrorNotice = ({ text }: { text: string }) => <Notice tone="attention" text={text} />;

export function BrandTitle({ subtitle }: { subtitle?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <Image source={logo} style={{ width: 28, height: 28, borderRadius: 7 }} accessibilityIgnoresInvertColors />
      <Text style={[type.heading, { color: t.onNav }]}>{subtitle ?? "DR.SEARCH"}</Text>
    </View>
  );
}

export function Loading() {
  const t = useTheme();
  return <View style={[s.center, { backgroundColor: t.bg }]}><ActivityIndicator color={t.primary} size="large" /></View>;
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ padding: space.xxl, alignItems: "center" }}>
      <Text style={[type.heading, { color: t.text }]}>{title}</Text>
      {hint ? <Text style={[type.body, { color: t.muted, marginTop: space.sm, textAlign: "center" }]}>{hint}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, overflow: "hidden" },
  accent: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4 },
  btn: { borderRadius: radius.md, borderWidth: 1.5, paddingVertical: 14, paddingHorizontal: space.lg, alignItems: "center", minHeight: 52, justifyContent: "center" },
  badge: { borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 3, alignSelf: "flex-start" },
  notice: { borderRadius: radius.sm, borderLeftWidth: 4, padding: space.md, marginBottom: space.md },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.lg, paddingVertical: 15 },
});

/** Horizontal filter pills (date ranges, review filters, post filters). */
export function Chips<T extends string>({ options, value, onChange }: { options: readonly (readonly [T, string])[]; value: NoInfer<T>; onChange(v: NoInfer<T>): void }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: space.xs }}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ paddingHorizontal: space.lg, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1,
              backgroundColor: on ? t.nav : t.card, borderColor: on ? t.nav : t.border }}>
            <Text style={[type.label, { color: on ? t.onNav : t.text }]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Settings-style row used in the Profile menu. */
export function MenuRow({ icon, label, onPress, badge }: { icon: ReactNode; label: string; onPress?: () => void; badge?: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button"
      style={({ pressed }) => [s.row, { backgroundColor: t.card, borderColor: t.border, opacity: onPress ? (pressed ? 0.85 : 1) : 0.6 }]}>
      <View style={{ width: 28, alignItems: "center" }}>{icon}</View>
      <Text style={[type.body, { color: t.text, flex: 1, fontWeight: "600" }]}>{label}</Text>
      {badge ? <Badge label={badge} tone="rating" /> : <Text style={{ color: t.muted, fontSize: 18 }}>›</Text>}
    </Pressable>
  );
}

/** Labelled text input with brand focus colour. */
export function Field({ label, value, onChangeText, multiline, maxLength, keyboardType, placeholder, hint }: {
  label: string; value: string; onChangeText(v: string): void; multiline?: boolean; maxLength?: number;
  keyboardType?: "default" | "phone-pad" | "url" | "email-address"; placeholder?: string; hint?: string;
}) {
  const t = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={[type.label, { color: t.muted, marginBottom: space.sm }]}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} multiline={multiline} maxLength={maxLength} keyboardType={keyboardType}
        placeholder={placeholder} placeholderTextColor={t.muted} autoCapitalize={keyboardType === "url" ? "none" : "sentences"}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={[type.body, { borderWidth: 1.5, borderColor: focus ? t.primary : t.border, backgroundColor: t.card, color: t.text,
          borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: 12, minHeight: multiline ? 120 : undefined, textAlignVertical: multiline ? "top" : "center" }]} />
      {hint ? <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>{hint}</Text> : null}
    </View>
  );
}
