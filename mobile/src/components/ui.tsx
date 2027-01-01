import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { FONT, radius, space, type, useTheme, type Theme } from "../lib/theme";
import { SpringPressable, useCountUp, useLoop } from "../lib/motion";

export const logo = require("../../assets/logo.png");
export type IconName = keyof typeof Ionicons.glyphMap;

type Tone = "primary" | "attention" | "rating" | "success" | "brand";
export const toneColor = (t: Theme, tone?: Tone) =>
  tone === "attention" ? t.orange : tone === "rating" ? t.gold : tone === "success" ? t.success : tone === "brand" ? t.royal : t.primary;

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle | ViewStyle[]; onPress?: () => void }) {
  const t = useTheme();
  const base = [s.card, { backgroundColor: t.card, borderColor: t.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return <SpringPressable onPress={onPress} accessibilityRole="button" scaleTo={0.985} style={base}>{children}</SpringPressable>;
}

/** Icon in a soft tinted circle. */
export function IconWell({ name, tone, size = 40 }: { name: IconName; tone?: Tone; size?: number }) {
  const t = useTheme();
  const c = toneColor(t, tone);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tone === "brand" ? t.tint(t.electric) : t.tint(c), alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={name} size={size * 0.52} color={tone === "rating" || tone === "attention" ? t.text : tone === "brand" ? t.navActive : c} />
    </View>
  );
}

/** One line of a figures panel: what it counts on the left, the number on the right. */
export function StatRow({ label, value, icon, last }: { label: string; value: string | number | undefined; icon: IconName; last?: boolean }) {
  const t = useTheme();
  const shown = useCountUp(value);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 50, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.border }}
      accessible accessibilityLabel={`${label}: ${value ?? "not loaded"}`}>
      <Ionicons name={icon} size={20} color={t.navActive} />
      <Text style={[type.body, { color: t.text, flex: 1 }]}>{label}</Text>
      <Text style={[type.title, { color: t.text, fontVariant: ["tabular-nums"] }]}>{shown}</Text>
    </View>
  );
}

export function Badge({ label, tone, center }: { label: string; tone?: Tone; /** Lines it up with the middle of its row. */ center?: boolean }) {
  const t = useTheme();
  const c = toneColor(t, tone);
  return (
    <View style={[s.badge, { backgroundColor: t.tint(c) }, center ? { alignSelf: "center" } : null]}>
      <Text style={[type.caption, { color: t.text, fontWeight: "600" }]}>{label}</Text>
    </View>
  );
}

export function Button({ title, onPress, variant = "primary", disabled, icon, compact }: {
  title: string; onPress(): void; variant?: "primary" | "secondary" | "ghost"; disabled?: boolean; icon?: IconName; compact?: boolean;
}) {
  const t = useTheme();
  const bg = variant === "primary" ? t.primary : "transparent";
  const fg = variant === "primary" ? t.onPrimary : t.navActive;
  return (
    <SpringPressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} scaleTo={0.97}
      style={[s.btn, compact ? { minHeight: 46, paddingVertical: 8, paddingHorizontal: space.lg } : null, { backgroundColor: bg, opacity: disabled ? 0.45 : 1 },
        variant === "secondary" ? { backgroundColor: t.card, borderWidth: 1.5, borderColor: t.borderStrong } : null]}>
      {icon ? <Ionicons name={icon} size={compact ? 18 : 20} color={fg} /> : null}
      <Text style={[type.heading, { color: fg, fontSize: compact ? 15.5 : 17, flexShrink: 1, textAlign: "center" }]}>{title}</Text>
    </SpringPressable>
  );
}

export function Stars({ n, size = 15, showNumber = true }: { n: number; size?: number; showNumber?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }} accessibilityLabel={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <Ionicons key={i} name="star" size={size} color={i <= n ? t.gold : t.borderStrong} />)}
      {showNumber ? <Text style={[type.label, { color: t.text, marginLeft: 6 }]}>{n} of 5</Text> : null}
    </View>
  );
}

export function Notice({ text, tone = "rating", icon }: { text: string; tone?: Tone; icon?: IconName }) {
  const t = useTheme();
  const c = toneColor(t, tone);
  return (
    <View style={[s.notice, { backgroundColor: t.tint(c) }]}>
      <Ionicons name={icon ?? (tone === "attention" ? "alert-circle" : "information-circle")} size={18} color={tone === "rating" ? t.text : c} />
      <Text style={[type.label, { color: t.text, flex: 1, fontWeight: "500" }]}>{text}</Text>
    </View>
  );
}

export const MockBanner = () => <Notice icon="flask-outline" text="Sample data. Nothing here comes from Google yet." />;
export const ErrorNotice = ({ text }: { text: string }) => <Notice tone="attention" text={text} />;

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
      <IconWell name={icon} size={72} tone="brand" />
      <Text style={[type.title, { color: t.text, marginTop: space.lg, fontSize: 20, textAlign: "center" }]}>{title}</Text>
      {hint ? <Text style={[type.body, { color: t.muted, marginTop: space.xs, textAlign: "center", maxWidth: 300 }]}>{hint}</Text> : null}
    </View>
  );
}

/** Section title with an optional action link on the right. */
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.sm, minHeight: 30 }}>
      <Text accessibilityRole="header" style={[type.heading, { color: t.text, fontSize: 19, lineHeight: 26, fontWeight: "700", flex: 1 }]}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8}>
          <Text style={[type.label, { color: t.link }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Initials avatar. */
export function Avatar({ name, size = 40 }: { name?: string | null; size?: number }) {
  const t = useTheme();
  const initials = (name ?? "?").split(/\s+/).filter(Boolean).filter((w) => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.tint(t.electric), alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: FONT, color: t.navActive, fontWeight: "700", fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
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
  card: { borderRadius: radius.lg, padding: space.lg, overflow: "hidden", borderWidth: 1 },
  btn: { flexDirection: "row", gap: space.sm, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: space.xl, alignItems: "center", minHeight: 54, justifyContent: "center" },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.sm, paddingHorizontal: 9, paddingVertical: 4, alignSelf: "flex-start" },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, borderRadius: radius.md, padding: space.md, marginBottom: space.sm },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: 11, minHeight: 58 },
});

/** Horizontal filter pills (date ranges, review filters, post filters). */
export function Chips<T extends string>({ options, value, onChange }: { options: readonly (readonly [T, string])[]; value: NoInfer<T>; onChange(v: NoInfer<T>): void }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.sm, paddingVertical: space.xs, paddingHorizontal: space.lg }}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ paddingHorizontal: space.lg, minHeight: 42, justifyContent: "center", borderRadius: radius.pill,
              backgroundColor: on ? t.navActive : t.card, borderWidth: 1, borderColor: on ? t.navActive : t.borderStrong }}>
            <Text style={[type.label, { color: on ? t.card : t.text }]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Two or three choices that are always visible together (date range, tone, tabs). */
export function Segmented<T extends string>({ options, value, onChange }: { options: readonly (readonly [T, string])[]; value: NoInfer<T>; onChange(v: NoInfer<T>): void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", backgroundColor: t.subtle, borderRadius: radius.md, padding: 4 }}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 42, paddingHorizontal: space.xs, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: on ? t.raised : "transparent" }}>
            <Text numberOfLines={1} style={[type.label, { fontSize: 15, color: on ? t.navActive : t.muted }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Keeps the screen's main button in reach of the thumb, under the scrolling content. */
export function BottomBar({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ padding: space.md, paddingHorizontal: space.lg, backgroundColor: t.card, borderTopWidth: 1, borderTopColor: t.border, gap: space.sm }}>{children}</View>;
}

/** Groups MenuRows into one rounded card with dividers. */
export function MenuGroup({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ borderRadius: radius.lg, backgroundColor: t.card, overflow: "hidden", borderWidth: 1, borderColor: t.border }}>{children}</View>;
}

/** Settings-style row. `note` explains it in a few words. */
export function MenuRow({ icon, label, note, onPress, badge, badgeTone = "rating", tone, last }: {
  icon: IconName; label: string; note?: string; onPress?: () => void; badge?: string; badgeTone?: Tone; tone?: Tone; last?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button"
      style={({ pressed }) => [s.row, { backgroundColor: pressed ? t.subtle : t.card }]}>
      <IconWell name={icon} tone={tone ?? "brand"} size={38} />
      <View style={{ flex: 1 }}>
        <Text style={[type.heading, { color: t.text }]}>{label}</Text>
        {note ? <Text style={[type.caption, { color: t.muted }]}>{note}</Text> : null}
      </View>
      {badge ? <Badge label={badge} tone={badgeTone} center /> : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={t.muted} /> : null}
      {last ? null : <View style={{ position: "absolute", left: 66, right: 0, bottom: 0, height: 1, backgroundColor: t.border }} />}
    </Pressable>
  );
}

/** Labelled text input: outlined, blue while typing. */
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
        borderColor: focus ? t.link : t.borderStrong, backgroundColor: t.card, borderRadius: radius.md, paddingHorizontal: space.lg }}>
        {icon ? <Ionicons name={icon} size={18} color={focus ? t.link : t.muted} style={multiline ? { marginTop: 14 } : undefined} /> : null}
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
