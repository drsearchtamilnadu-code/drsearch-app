import { useCallback, useState } from "react";
import { Alert, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { ACCOUNT_STATUS, connectGoogle } from "../../lib/google";
import { space, type, useTheme } from "../../lib/theme";
import { Badge, Button, Card, IconWell } from "../../components/ui";

export default function GoogleConnection() {
  const t = useTheme();
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setAccounts(await api<any[]>(`/clients/${user!.clientId}/google/accounts`)); } finally { setLoading(false); }
  }, [user]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function reconnect() {
    try { if (await connectGoogle()) router.push("/locations"); } catch (e: any) { Alert.alert("Could not connect", e.message); }
  }
  function disconnect() {
    const run = async () => { await api("/google/disconnect", { method: "POST" }); await load(); };
    if (Platform.OS === "web") return void run(); // browser preview: no native confirm dialog
    Alert.alert("Disconnect Google?",
      "DR.SEARCH will revoke its Google access and delete your synced locations, reviews and reply history from DR.SEARCH. Your Google profile itself is not changed.", [
      { text: "Cancel", style: "cancel" },
      { text: "Disconnect", style: "destructive", onPress: async () => { await api("/google/disconnect", { method: "POST" }); await load(); } },
    ]);
  }

  const needsReconnect = accounts.some((a) => a.status !== "connected");
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[t.primary]} />}>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.sm }}>
          <IconWell name="link-outline" tone="brand" size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[type.heading, { color: t.text }]}>Google Business Profile</Text>
            <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{accounts.length ? "Connected accounts" : "Not connected yet"}</Text>
          </View>
        </View>
        {accounts.map((a) => {
          const st = ACCOUNT_STATUS[a.status] ?? ACCOUNT_STATUS.api_error;
          return (
            <View key={a.id} style={{ paddingVertical: space.sm, gap: space.xs }}>
              <Text style={[type.body, { color: t.text }]}>{a.display_name}</Text>
              <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
                <Badge label={st.label} tone={st.tone} />
                <Text style={[type.caption, { color: t.muted }]}>{a.managed_locations} location{a.managed_locations === 1 ? "" : "s"} managed</Text>
              </View>
            </View>
          );
        })}
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {accounts.length === 0 || needsReconnect ? <Button icon="link-outline" title={accounts.length ? "Reconnect Google" : "Connect Google"} onPress={reconnect} /> : null}
          {accounts.length ? <Button icon="location-outline" title="Manage locations" variant="secondary" onPress={() => router.push("/locations")} /> : null}
          {accounts.length ? <Button icon="unlink-outline" variant="ghost" title="Disconnect Google" onPress={disconnect} /> : null}
        </View>
      </Card>
      <Text style={[type.caption, { color: t.muted }]}>DR.SEARCH uses Google's official sign-in and only the Business Profile permission. We never see your Google password.</Text>
    </ScrollView>
  );
}
