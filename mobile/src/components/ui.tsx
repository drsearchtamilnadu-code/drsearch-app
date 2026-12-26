import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { radius, shadow, space, type, useTheme, type Theme } from "../lib/theme";
import { SpringPressable, useCountUp, useLoop } from "../lib/motion";

export const logo = require("../../assets/logo.png");
export type IconName = keyof typeof Ionicons.glyphMap;

type Tone = "primary" | "attention" | "rating" | "success" | "brand";
export const toneColor = (t: Theme, tone?: Tone) =>
  tone === "attention" ? t.orange : tone === "rating" ? t.gold : tone === "success" ? t.success : tone === "brand" ? t.royal : t.primary;

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle | ViewStyle[]; onPress?: () => void }) {
  const t = useTheme();
  const base = [s.card, shadow, { backgroundColor: t.card }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return <SpringPressable onPress={onPress} accessibilityRole="button" scaleTo={0.97} style={base}>{children}</SpringPressable>;
}

/** Brand gradient surface (Deep Royal Blue to Electric Blue) for hero areas. */
export function Hero({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  const a = useLoop(7000), b = useLoop(9000, 600);
  const drift = (v: Animated.Value, x: number, y: number) => ({ transform: [
    { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
    { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) },
    { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] });
  return (
    <LinearGradient colors={t.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, style]}>
      <Animated.View style={[s.orb, { width: 220, height: 220, right: -70, top: -90 }, drift(a, -18, 14)]} />
      <Animated.View style={[s.orb, { width: 140, height: 140, left: -50, bottom: -70 }, drift(b, 16, -12)]} />
      {children}
    </LinearGradient>
  );
}

/** Tinted rounded square holding an icon. */
export function IconWell({ name, tone, size = 40 }: { name: IconName; tone?: Tone; size?: number }) {
  const t = useTheme();
  const c = toneColor(t, tone);
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: t.tint(c), alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={name} size={size * 0.5} color={tone === "rating" || tone === "attention" ? t.text : c} />
    </View>
  );
}

/** KPI tile: icon, big number, label. */
export function Stat({ label, value, tone, icon }: { label: string; value: string | number | undefined; tone?: Tone; icon?: IconName }) {
  const t = useTheme();
  return (
    <Card style={{ flex: 1, minWidth: "45%", padding: space.lg }}>
      <IconWell name={icon ?? "stats-chart-outline"} tone={tone} size={36} />
      <Text style={[type.display, { color: t.text, marginTop: space.md, fontSize: 26 }]}>{useCountUp(value)}</Text>
      <Text style={[type.label, { color: t.muted, marginTop: 2 }]}>{label}</Text>
    </Card>
  );
}

export function Badge({ label, tone }: { label: string; tone?: Tone }) {
  const t = useTheme();
  const c = toneColor(t, tone);
  return (
    <View style={[s.badge, { backgroundColor: t.tint(c) }]}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />
      <Text style={[type.caption, { color: t.text, fontWeight: "700" }]}>{label}</Text>
    </View>
  );
}

export function Button({ title, onPress, variant = "primary", disabled, icon, compact }: {
  title: string; onPress(): void; variant?: "primary" | "secondary" | "ghost"; disabled?: boolean; icon?: IconName; compact?: boolean;
}) {
  const t = useTheme();
  const bg = variant === "primary" ? t.primary : variant === "secondary" ? t.subtle : "transparent";
  const fg = variant === "primary" ? t.onPrimary : t.navActive;
  return (
    <SpringPressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} scaleTo={0.95}
      style={[s.btn, compact ? { minHeight: 44, paddingVertical: 10 } : null, { backgroundColor: bg, opacity: disabled ? 0.45 : 1 },
        variant === "primary" && !disabled ? { ...shadow, shadowColor: t.primary, shadowOpacity: 0.25 } : null]}>
      {icon ? <Ionicons name={icon} size={compact ? 18 : 20} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: compact ? 15 : 17, fontWeight: "700" }}>{title}</Text>
    </SpringPressable>
  );
}

export function Stars({ n, size = 15, showNumber = true }: { n: number; size?: number; showNumber?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }} accessibilityLabel={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <Ionicons key={i} name="star" size={size} color={i <= n ? t.gold : t.border} />)}
      {showNumber ? <Text style={[type.label, { color: t.text, marginLeft: 6 }]}>{n}.0</Text> : null}
    </View>
  );
}

export function Notice({ text, tone = "rating", icon }: { text: string; tone?: Tone; icon?: IconName }) {
  const t = useTheme();
  const c = toneColor(t, tone);
  return (
    <View style={[s.notice, { backgroundColor: t.tint(c) }]}>
      <Ionicons name={icon ?? (tone === "attention" ? "alert-circle" : "information-circle")} size={18} color={tone === "rating" ? t.text : c} />
      <Text style={[type.caption, { color: t.text, flex: 1, lineHeight: 18 }]}>{text}</Text>
    </View>
  );
}

export const MockBanner = () => <Notice icon="flask-outline" text="Sample data: Google API access is pending approval. Nothing here is real Google data." />;
export const ErrorNotice = ({ text }: { text: string }) => <Notice tone="attention" text={text} />;

export function BrandTitle({ subtitle }: { subtitle?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <Image source={logo} style={{ width: 32, height: 32, borderRadius: 9 }} accessibilityIgnoresInvertColors />
      <Text style={[type.heading, { color: t.text, fontSize: 18, fontWeight: "800" }]}>{subtitle ?? "DR.SEARCH"}</Text>
    </View>
  );
}

/** Loading state: the logo breathes instead of a spinner. */
export function Loading() {
  const t = useTheme();
  const v = useLoop(1400);
  return (
    <View style={[s.center, { backgroundColor: t.bg }]} accessibilityLabel="Loading">
      <Animated.Image source={logo} style={{ width: 64, height: 64, borderRadius: 18,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.04] }) }] }} />
    </View>
  );
}

export function Empty({ title, hint, icon = "file-tray-outline" }: { title: string; hint?: string; icon?: IconName }) {
  const t = useTheme();
  return (
    <View style={{ padding: space.xxl, alignItems: "center" }}>
      <Bob><IconWell name={icon} size={64} tone="brand" /></Bob>
      <Text style={[type.heading, { color: t.text, marginTop: space.lg }]}>{title}</Text>
      {hint ? <Text style={[type.body, { color: t.muted, marginTop: space.xs, textAlign: "center", maxWidth: 300 }]}>{hint}</Text> : null}
    </View>
  );
}

/** Section title with an optional action link on the right. */
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.sm }}>
      <Text style={[type.heading, { color: t.text, fontSize: 17 }]}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8}>
          <Text style={[type.label, { color: t.navActive }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Round initials avatar. */
export function Avatar({ name, size = 40 }: { name?: string | null; size?: number }) {
  const t = useTheme();
  const initials = (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.subtle, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: t.navActive, fontWeight: "800", fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

/** Gently floats its child up and down (empty states). */
function Bob({ children }: { children: ReactNode }) {
  const v = useLoop(2600);
  return <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] }}>{children}</Animated.View>;
}

/** Fills from empty to its value when it appears or changes. */
export function ProgressBar({ value, tone = "success" }: { value: number; tone?: Tone }) {
  const t = useTheme();
  const w = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(w, { toValue: Math.max(0, Math.min(1, value)), duration: 900, delay: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [value, w]);
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: t.subtle, overflow: "hidden" }}>
      <Animated.View style={{ width: w.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }), height: "100%", borderRadius: 4, backgroundColor: toneColor(t, tone) }} />
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space.lg, overflow: "hidden" },
  hero: { borderRadius: radius.xl, padding: space.xl, overflow: "hidden" },
  orb: { position: "absolute", borderRadius: 999, backgroundColor: "#FFFFFF14" },
  btn: { flexDirection: "row", gap: space.sm, borderRadius: radius.pill, paddingVertical: 14, paddingHorizontal: space.xl, alignItems: "center", minHeight: 52, justifyContent: "center" },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, borderRadius: radius.md, padding: space.md, marginBottom: space.sm },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: 14 },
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
            style={{ paddingHorizontal: space.lg, paddingVertical: 9, borderRadius: radius.pill,
              backgroundColor: on ? t.navActive : t.card, borderWidth: 1, borderColor: on ? t.navActive : t.border }}>
            <Text style={[type.label, { color: on ? t.card : t.text }]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Groups MenuRows into one rounded card with dividers. */
export function MenuGroup({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={[{ borderRadius: radius.lg, backgroundColor: t.card, overflow: "hidden" }, shadow]}>{children}</View>;
}

/** Settings-style row. */
export function MenuRow({ icon, label, onPress, badge, tone, last }: { icon: IconName; label: string; onPress?: () => void; badge?: string; tone?: Tone; last?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button"
      style={({ pressed }) => [s.row, { backgroundColor: pressed ? t.subtle : t.card, opacity: onPress ? 1 : 0.65 },
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}>
      <IconWell name={icon} tone={tone ?? "brand"} size={36} />
      <Text style={[type.body, { color: t.text, flex: 1, fontWeight: "600" }]}>{label}</Text>
      {badge ? <Badge label={badge} tone="rating" /> : <Ionicons name="chevron-forward" size={18} color={t.muted} />}
    </Pressable>
  );
}

/** Labelled text input: soft filled field, Electric Blue focus ring. */
export function Field({ label, value, onChangeText, multiline, maxLength, keyboardType, placeholder, hint, secure, icon, prefix }: {
  label: string; value: string; onChangeText(v: string): void; multiline?: boolean; maxLength?: number;
  keyboardType?: "default" | "phone-pad" | "url" | "email-address"; placeholder?: string; hint?: string; secure?: boolean; icon?: IconName;
  /** Fixed text before the input, e.g. "+91". */
  prefix?: string;
}) {
  const t = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={[type.label, { color: t.text, marginBottom: space.sm }]}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: multiline ? "flex-start" : "center", gap: space.sm, borderWidth: 1.5,
        borderColor: focus ? t.primary : "transparent", backgroundColor: focus ? t.card : t.subtle, borderRadius: radius.md, paddingHorizontal: space.lg }}>
        {icon ? <Ionicons name={icon} size={18} color={focus ? t.primary : t.muted} style={multiline ? { marginTop: 14 } : undefined} /> : null}
        {prefix ? <Text style={[type.body, { color: t.text, fontWeight: "700" }]}>{prefix}</Text> : null}
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} multiline={multiline} maxLength={maxLength} keyboardType={keyboardType}
          secureTextEntry={secure} placeholder={placeholder} placeholderTextColor={t.muted}
          autoCapitalize={keyboardType === "url" || keyboardType === "email-address" ? "none" : "sentences"}
          onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          style={[type.body, { flex: 1, minWidth: 0, width: "100%", color: t.text, paddingVertical: 13, minHeight: multiline ? 120 : undefined,
            textAlignVertical: multiline ? "top" : "center", outlineStyle: "none" } as any]} />
      </View>
      {hint ? <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>{hint}</Text> : null}
    </View>
  );
}

/**
 * Solid strip behind the status bar. Android draws apps edge to edge, so without it
 * scrolled content shows through under the clock and battery icons.
 */
export function StatusBarShield({ color }: { color?: string }) {
  const t = useTheme();
  const { top } = useSafeAreaInsets();
  if (!top) return null;
  return <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: top, backgroundColor: color ?? t.bg, zIndex: 10 }} />;
}
