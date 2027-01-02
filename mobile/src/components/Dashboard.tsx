import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, type Href } from "expo-router";
import { SpringPressable, useCountUp } from "../lib/motion";
import { radius, space, type, useTheme } from "../lib/theme";
import { IconWell, type IconName } from "./ui";

type Sums = { impressions: number; calls: number };
export interface Insights {
  days: number; first_reviews_read: boolean;
  performance: { status: "ok"; until: string; previous: Sums } & Sums | { status: "not_connected" | "not_set_up" | "unavailable" };
  ranking: { status: "ok"; best: number | null; keywords: { keyword: string; position: number | null; checked_at: string }[] } | { status: "not_connected" | "not_set_up" | "no_keywords" | "unavailable" };
}

const grouped = (s: string) => (/^\d{4,}$/.test(s) ? Number(s).toLocaleString("en-IN") : s);

function Tile({ icon, title, value, unit, note, noteIcon, onPress }: { icon: IconName; title: string; value: string | number | null; unit?: string; note: string; noteIcon?: IconName; onPress?: () => void }) {
  const t = useTheme();
  const shown = useCountUp(value, 700);
  return (
    <View style={{ flex: 1 }}>
      <SpringPressable onPress={onPress} disabled={!onPress} scaleTo={0.97} accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={`${title}: ${value ?? "no number"} ${unit ?? ""}. ${note}`}
        style={{ minHeight: 148, padding: space.md, borderRadius: radius.lg, backgroundColor: t.card, borderWidth: 1, borderColor: t.border, justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <IconWell name={icon} tone="brand" size={34} />
          <Text numberOfLines={1} style={[type.label, { color: t.text, flex: 1 }]}>{title}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
          <Text style={[type.display, { color: t.text, fontVariant: ["tabular-nums"] }]}>{value == null ? "–" : grouped(String(shown))}</Text>
          {unit ? <Text numberOfLines={1} style={[type.caption, { color: t.muted, flexShrink: 1 }]}>{unit}</Text> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {noteIcon ? <Ionicons name={noteIcon} size={15} color={t.navActive} /> : null}
          <Text numberOfLines={2} style={[type.caption, { color: t.muted, flex: 1 }]}>{note}</Text>
          {onPress ? <Ionicons name="chevron-forward" size={15} color={t.muted} /> : null}
        </View>
      </SpringPressable>
    </View>
  );
}

/** Change against the same number of days before. Nothing is claimed when there is nothing to compare with. */
function change(now: number, before: number, days: number): { note: string; noteIcon?: IconName } {
  if (!before) return { note: `Last ${days} days` };
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? { note: `Same as the ${days} days before` } : { note: `${Math.abs(p)}% ${p > 0 ? "more" : "less"} than before`, noteIcon: p > 0 ? "trending-up" : "trending-down" };
}

const WHY = { not_connected: "Connect Google first", not_set_up: "Not available yet", unavailable: "No numbers from Google yet" } as const;

/** Impressions, calls, reviews and ranking at the top of Home. `data` is null while Google is being asked. */
export function Dashboard({ data, failed, summary }: { data: Insights | null; failed: boolean; summary: any }) {
  const t = useTheme();
  const p = data?.performance, r = data?.ranking;
  const wait = failed ? "Couldn't load. Pull down to try again" : "Loading…";
  const why = p ? (p.status === "ok" ? "" : WHY[p.status]) : wait;
  const open = (to: Href) => () => router.push(to);
  const avg = summary?.average_rating ? Number(summary.average_rating).toFixed(1) : null;
  const ranking = !r ? { value: null, note: wait }
    : r.status === "ok" ? { value: r.best ? `#${r.best}` : "60+", note: `Best of ${r.keywords.length} ${r.keywords.length === 1 ? "keyword" : "keywords"}` }
    : { value: null, note: r.status === "no_keywords" ? "Choose your keywords" : WHY[r.status] };
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", gap: space.md }}>
        {p?.status === "ok" ? <Tile icon="eye-outline" title="Impressions" value={p.impressions} {...change(p.impressions, p.previous.impressions, data!.days)} /> : <Tile icon="eye-outline" title="Impressions" value={null} note={why} />}
        {p?.status === "ok" ? <Tile icon="call-outline" title="Calls" value={p.calls} {...change(p.calls, p.previous.calls, data!.days)} /> : <Tile icon="call-outline" title="Calls" value={null} note={why} />}
      </View>
      <View style={{ flexDirection: "row", gap: space.md }}>
        <Tile icon="star-outline" title="Reviews" value={summary?.total_reviews ?? null} unit={avg ? `${avg} ★` : undefined}
          note={summary ? `${summary.reviews_in_period} new in ${summary.days} days` : "Loading…"} onPress={open("/reviews")} />
        <Tile icon="trending-up-outline" title="Ranking" value={ranking.value} note={ranking.note} onPress={r && r.status !== "not_connected" ? open("/rankings") : undefined} />
      </View>
      {p?.status === "ok" ? <Text style={[type.caption, { color: t.muted }]}>Impressions count how often your profile was shown on Google Search and Maps. Google's numbers run up to {new Date(`${p.until}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.</Text> : null}
    </View>
  );
}
