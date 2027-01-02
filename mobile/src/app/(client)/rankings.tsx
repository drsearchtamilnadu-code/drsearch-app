import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { ago } from "../../lib/time";
import { space, type, useTheme } from "../../lib/theme";
import type { Insights } from "../../components/Dashboard";
import { Button, Card, Empty, ErrorNotice, MockBanner } from "../../components/ui";

/** Where the business comes up on Google for each keyword the client chose. */
export default function Rankings() {
  const t = useTheme();
  const { user } = useAuth();
  const [d, setD] = useState<(Insights & { includes_mock_data?: boolean }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    try { setD(await api(`/clients/${user!.clientId}/insights?days=30`)); setError(""); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, [user]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const r = d?.ranking;
  const choose = <Button title={r?.status === "ok" ? "Change keywords" : "Choose keywords"} icon="search-outline" variant={r?.status === "ok" ? "secondary" : "primary"} onPress={() => router.push("/services")} />;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[t.primary]} />}>
      {error ? <ErrorNotice text={error} /> : null}
      {d?.includes_mock_data ? <MockBanner /> : null}
      {r?.status === "ok" ? (<>
        <Card style={{ paddingVertical: space.xs }}>
          {r.keywords.map((k, i) => (
            <View key={k.keyword} style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: t.border }}>
              <View style={{ flex: 1 }}>
                <Text style={[type.heading, { color: t.text }]}>{k.keyword}</Text>
                <Text style={[type.caption, { color: t.muted }]}>{k.position ? "" : "Not in the first 60 results. "}Checked {ago(k.checked_at).toLowerCase()}</Text>
              </View>
              <Text style={[type.title, { color: t.text }]}>{k.position ? `#${k.position}` : "60+"}</Text>
            </View>
          ))}
        </Card>
        <Text style={[type.caption, { color: t.muted }]}>Your place in Google's search results for people near your business. It is checked once a day for up to 5 keywords. Customers can see a slightly different order, depending on where they are.</Text>
        {choose}
      </>) : r?.status === "no_keywords" ? (<>
        <Empty icon="search-outline" title="Choose your keywords" hint="Pick the words customers search for, and see where your business comes up." />{choose}
      </>) : r ? (
        <Empty icon="trending-up-outline" title="No ranking yet" hint={r.status === "not_set_up" ? "Ranking is not switched on for DR.SEARCH AI yet." : "We couldn't read your position from Google. Please look again later."} />
      ) : null}
    </ScrollView>
  );
}
