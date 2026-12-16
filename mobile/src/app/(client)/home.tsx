import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, Text, View } from "react-native";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Button, Card, MockBanner, Stat } from "../../components/ui";

export default function Home() {
  const t = useTheme();
  const { user } = useAuth();
  const [d, setD] = useState<any>(null);
  const [locations, setLocations] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [dash, locs] = await Promise.all([api(`/clients/${user!.clientId}/dashboard`), api<any[]>(`/clients/${user!.clientId}/locations`)]);
      setD(dash); setLocations(locs);
    } catch (e: any) { Alert.alert("Could not load", e.message); }
    finally { setRefreshing(false); }
  }, [user]);
  useEffect(() => { load(); }, [load]);

  async function connect() {
    try {
      const r = await api("/google/connect", { method: "POST" });
      if (r.mode === "live") {
        const WebBrowser = await import("expo-web-browser");
        await WebBrowser.openAuthSessionAsync(r.authUrl, "drsearch://google-connected");
      }
      for (const l of await api<any[]>(`/clients/${user!.clientId}/locations`)) await api(`/locations/${l.id}/sync-reviews`, { method: "POST" });
      await load();
    } catch (e: any) { Alert.alert("Could not connect", e.message); }
  }

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, gap: space.md }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}>
      {d?.includes_mock_data || locations.some((l) => l.is_mock) ? <MockBanner /> : null}
      {locations.length === 0 ? (
        <Card>
          <Text style={[type.title, { color: t.text }]}>Connect your Google Business Profile</Text>
          <Text style={[type.body, { color: t.muted, marginTop: space.sm, marginBottom: space.lg }]}>You sign in on Google's own page. DR.SEARCH never sees your Google password.</Text>
          <Button title="CONNECT GOOGLE BUSINESS PROFILE" onPress={connect} />
        </Card>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
        <Stat label="Locations" value={d?.locations ?? "–"} />
        <Stat label="Average rating" value={d?.average_rating ?? "–"} tone="rating" />
        <Stat label="Total reviews" value={d?.total_reviews ?? "–"} />
        <Stat label="New reviews" value={d?.new_reviews ?? "–"} />
        <Stat label="Replied" value={d?.replied ?? "–"} tone="success" />
        <Stat label="Negative" value={d?.negative ?? "–"} tone="attention" />
      </View>
      {locations.map((l) => (
        <Card key={l.id}>
          <Text style={[type.heading, { color: t.text }]}>{l.title}</Text>
          <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>{[l.category, l.address].filter(Boolean).join(" · ")}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}
