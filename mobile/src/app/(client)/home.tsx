import { useCallback, useState } from "react";
import { Alert, RefreshControl, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { connectGoogle } from "../../lib/google";
import { space, type, useTheme } from "../../lib/theme";
import { Badge, Button, Card, Chips, MockBanner } from "../../components/ui";

const RANGES = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] as const;

export default function Home() {
  const t = useTheme();
  const { user } = useAuth();
  const cid = user!.clientId!;
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [loc, setLoc] = useState("all");
  const [d, setD] = useState<any>(null);
  const [biz, setBiz] = useState<any>(null);
  const [locations, setLocations] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const qs = `?days=${days}${loc !== "all" ? `&location=${loc}` : ""}`;
      const [dash, locs, b] = await Promise.all([api(`/clients/${cid}/dashboard${qs}`), api<any[]>(`/clients/${cid}/locations`), api(`/clients/${cid}/business`)]);
      setD(dash); setLocations(locs.filter((l) => l.is_managed)); setBiz(b);
    } catch (e: any) { Alert.alert("Could not load", e.message); }
    finally { setRefreshing(false); }
  }, [cid, days, loc]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function connect() {
    try { if (await connectGoogle()) router.push("/locations"); } catch (e: any) { Alert.alert("Could not connect", e.message); }
  }

  const tile = (icon: keyof typeof Ionicons.glyphMap, value: any, label: string, accent: string) => (
    <Card style={{ flex: 1, minWidth: "45%" }}>
      <Ionicons name={icon} size={20} color={accent} />
      <Text style={[type.display, { color: t.text, marginTop: space.sm }]}>{value ?? "–"}</Text>
      <Text style={[type.label, { color: t.muted, marginTop: space.xs }]}>{label}</Text>
    </Card>
  );

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, gap: space.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}>
      <Text style={[type.title, { color: t.text, fontSize: 24 }]} numberOfLines={1}>{biz?.business_name ?? " "}</Text>
      {d?.includes_mock_data || locations.some((l) => l.is_mock) ? <MockBanner /> : null}
      {locations.length === 0 ? (
        <View style={{ backgroundColor: t.nav, borderRadius: 20, padding: space.xl }}>
          <Ionicons name="logo-google" size={28} color={t.white} />
          <Text style={[type.title, { color: t.onNav, marginTop: space.md }]}>Connect your Google Business Profile</Text>
          <Text style={[type.body, { color: t.onNavMuted, marginTop: space.sm, marginBottom: space.lg }]}>
            Authorise access with Google to see reviews, publish replies and schedule posts. You sign in on Google's own page.
          </Text>
          <Button title="Connect Google Business Profile" onPress={connect} />
        </View>
      ) : null}
      <Chips options={RANGES} value={days} onChange={setDays} />
      {locations.length > 1 ? <Chips options={[["all", "All locations"], ...locations.map((l) => [l.id, l.title] as const)]} value={loc} onChange={setLoc} /> : null}
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={[type.label, { color: t.muted }]}>Reviews in last {days} days</Text>
          <Badge label={`${d?.new_reviews ?? 0} new`} tone={d?.new_reviews ? "attention" : "primary"} />
        </View>
        <Text style={[type.display, { color: t.text, fontSize: 40, marginTop: space.sm }]}>{d?.reviews_in_period ?? "–"}</Text>
        <Text style={[type.caption, { color: t.muted }]}>
          {d?.locations ?? 0} connected location{d?.locations === 1 ? "" : "s"} · average {d?.average_rating ?? "–"}★ · internal statistics
        </Text>
      </Card>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
        {tile("sparkles-outline", d?.ai_replies, "AI replies", t.primary)}
        {tile("location-outline", d?.locations, "Locations", t.royal)}
        {tile("time-outline", d?.scheduled_posts, "Scheduled posts", t.gold)}
        {tile("checkmark-done-outline", d?.published_posts, "Published posts", t.success)}
        {tile("alert-circle-outline", d?.awaiting_approval, "Awaiting approval", t.orange)}
        {tile("thumbs-down-outline", d?.negative, "Negative reviews", t.orange)}
      </View>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={[type.heading, { color: t.text }]}>Subscription</Text>
          <Badge label={d?.subscription?.status === "active" ? "Active" : "Not subscribed"} tone={d?.subscription?.status === "active" ? "success" : "rating"} />
        </View>
        <Text style={[type.body, { color: t.muted, marginTop: space.xs }]}>Plan: {d?.subscription?.plan_name ?? "None yet"}</Text>
        <View style={{ marginTop: space.md }}><Button title="View plans" variant="secondary" onPress={() => router.push("/billing")} /></View>
      </Card>
    </ScrollView>
  );
}
