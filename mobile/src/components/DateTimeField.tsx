import { useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radius, space, type, useTheme } from "../lib/theme";
import { Button } from "./ui";

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const TIMES = Array.from({ length: 36 }, (_, i) => { const m = 6 * 60 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 ? "30" : "00"}`; }); // 6 am to 11:30 pm
const pad = (n: number) => String(n).padStart(2, "0");
const day = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
/** Now in India, whatever the phone's own time zone is. */
const indiaNow = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 16).replace("T", " ");
const time12 = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`; };
export const readable = (v: string) => {
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})$/);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1].slice(0, 3)} ${m[1]}, ${time12(m[4])}` : v;
};

/** Date and time chosen from a calendar. The value is India time, written "2026-12-24 18:00". */
export function DateTimeField({ label, value, onChange, defaultTime = "10:00", hint, started }: { label: string; value: string; onChange(v: string): void; defaultTime?: string; hint?: string; /** An offer may have begun earlier today. */ started?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState(defaultTime);
  const [month, setMonth] = useState({ y: 2027, m: 0 });
  const strip = useRef<ScrollViewInstance>(null);
  const now = indiaNow(), today = now.slice(0, 10);

  function show() {
    const [d, tm] = value ? value.split(" ") : ["", defaultTime];
    const [y, m] = (d || today).split("-").map(Number);
    setDate(d); setTime(tm); setMonth({ y, m: m - 1 }); setOpen(true);
  }
  const step = (n: number) => setMonth(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (m + n + 12) % 12 }));
  const blanks = (new Date(Date.UTC(month.y, month.m, 1)).getUTCDay() + 6) % 7;
  const last = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const atFirst = day(month.y, month.m, 1) <= today;
  const times = TIMES.includes(time) ? TIMES : [...TIMES, time].sort();
  const gone = (tm: string) => !started && `${date} ${tm}` <= now;

  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={[type.label, { color: t.text, marginBottom: space.sm }]}>{label}</Text>
      <Pressable onPress={show} accessibilityRole="button" accessibilityLabel={`${label}, ${value ? readable(value) : "not chosen"}`}
        style={{ flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 52, borderWidth: 1.5, borderColor: t.borderStrong, backgroundColor: t.card, borderRadius: radius.md, paddingHorizontal: space.lg }}>
        <Ionicons name="calendar-outline" size={19} color={t.navActive} />
        <Text style={[type.body, { color: value ? t.text : t.muted, flex: 1 }]}>{value ? readable(value) : "Choose a date and time"}</Text>
      </Pressable>
      {hint ? <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>{hint}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: "#071A3D99" }} onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close calendar" />
        <View style={{ backgroundColor: t.card, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.lg + insets.bottom, gap: space.md }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={[type.title, { color: t.text, flex: 1, fontSize: 20 }]}>{MONTHS[month.m]} {month.y}</Text>
            {([[-1, "chevron-back", "Previous month"], [1, "chevron-forward", "Next month"]] as const).map(([n, icon, name]) => (
              <Pressable key={n} onPress={() => step(n)} disabled={n < 0 && atFirst} accessibilityRole="button" accessibilityLabel={name}
                style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: n < 0 && atFirst ? 0.3 : 1 }}>
                <Ionicons name={icon} size={22} color={t.navActive} />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {DAYS.map((d) => <Text key={d} style={[type.caption, { width: "14.28%", textAlign: "center", color: t.muted }]}>{d}</Text>)}
            {Array.from({ length: blanks }, (_, i) => <View key={`b${i}`} style={{ width: "14.28%", height: 42 }} />)}
            {Array.from({ length: last }, (_, i) => {
              const v = day(month.y, month.m, i + 1), on = v === date, past = v < today;
              return (
                <Pressable key={v} onPress={() => setDate(v)} disabled={past} accessibilityRole="button" accessibilityLabel={`${i + 1} ${MONTHS[month.m]}`} accessibilityState={{ selected: on, disabled: past }}
                  style={{ width: "14.28%", height: 42, alignItems: "center", justifyContent: "center" }}>
                  <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: on ? t.primary : "transparent", borderWidth: v === today && !on ? 1.5 : 0, borderColor: t.borderStrong }}>
                    <Text style={[type.body, { color: on ? t.onPrimary : past ? t.borderStrong : t.text, fontWeight: on ? "700" : "500" }]}>{i + 1}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}
            onLayout={() => strip.current?.scrollTo({ x: Math.max(0, TIMES.indexOf(time) - 1) * 94, animated: false })}>
            {times.map((tm) => {
              const on = tm === time, off = !!date && gone(tm);
              return (
                <Pressable key={tm} onPress={() => setTime(tm)} disabled={off} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }}
                  style={{ width: 86, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: 1, opacity: off ? 0.4 : 1,
                    borderColor: on ? t.primary : t.borderStrong, backgroundColor: on ? t.primary : t.card }}>
                  <Text style={[type.label, { color: on ? t.onPrimary : t.text }]}>{time12(tm)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Button title={date ? `Set ${readable(`${date} ${time}`)}` : "Choose a day"} disabled={!date || gone(time)} onPress={() => { onChange(`${date} ${time}`); setOpen(false); }} />
          {value ? <Button compact variant="ghost" title="Clear" onPress={() => { onChange(""); setOpen(false); }} /> : null}
        </View>
      </Modal>
    </View>
  );
}
