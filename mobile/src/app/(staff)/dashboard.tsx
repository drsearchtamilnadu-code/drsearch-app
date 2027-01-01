import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { palette, space, type, useTheme } from "../../lib/theme";
import { Badge, Card, IconWell, MenuGroup, MenuRow, ProgressBar, SectionHeader, StatRow, StatusBarShield } from "../../components/ui";
import { ShopHeader } from "../../components/ShopHeader";

const STATUS_LABEL: Record<string, string> = {
  not_configured: "Not configured", approval_pending: "API approval pending", api_approved: "API approved",
  oauth_configured: "OAuth configured", connected: "Connected", authorization_expired: "Authorization expired",
  permission_revoked: "Permission revoked", api_error: "API error",
};

export default function Dashboard() {
  const t = useTheme();
  const { user } = useAuth();
  const admin = user?.role === "super_admin";
  const [stats, setStats] = useState<any>(null);
  const [gcfg, setGcfg] = useState<any>(null);
  const [ready, setReady] = useState<{ ready: boolean; items: { key: string; label: string; done: boolean; detail?: string }[] } | null>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      setClients(await api<any[]>("/clients"));
      if (admin) { setStats(await api("/admin/stats")); setGcfg(await api("/admin/google-config")); setReady(await api("/admin/google-readiness")); }
    } finally { setRefreshing(false); }
  }, [admin]);
  useEffect(() => { load(); }, [load]);

  const done = ready?.items.filter((i) => i.done).length ?? 0;
  const pending = stats?.pending_approvals ?? 0;
  const [steps, setSteps] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
    <StatusBarShield color={palette.royal} />
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ paddingBottom: space.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}>
      <ShopHeader title={`Hi, ${user?.fullName?.split(" ")[0] ?? ""}`} subtitle={admin ? "Admin" : "DR.SEARCH AI team"} />
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.lg }}>
      <SectionHeader title={pending > 0 ? "To do" : "Your clients"} />
      <MenuGroup>
        {pending > 0 ? <MenuRow icon="hourglass-outline" tone="attention" label={`${pending} repl${pending === 1 ? "y" : "ies"} to approve`} note="Check the AI drafts before they go live" onPress={() => router.push("/clients")} /> : null}
        <MenuRow icon="business-outline" label="Open clients" note={`${clients.length} client${clients.length === 1 ? "" : "s"}. Read and reply to their reviews`} onPress={() => router.push("/clients")} last={!admin} />
        {admin ? <MenuRow icon="notifications-outline" label="Send notification" note="Message every client, or just one" onPress={() => router.push("/notify")} last /> : null}
      </MenuGroup>

      {admin && stats ? (<>
        <SectionHeader title="Overview" />
        <Card style={{ paddingVertical: space.xs }}>
          <StatRow icon="storefront-outline" label="Active clients" value={stats.active_clients} />
          <StatRow icon="people-outline" label="All clients" value={stats.total_clients} />
          <StatRow icon="location-outline" label="Locations" value={stats.locations} />
          <StatRow icon="star-outline" label="Reviews" value={stats.reviews} />
          <StatRow icon="arrow-undo-outline" label="Replies published" value={stats.replies_published} />
          <StatRow icon="sparkles-outline" label="AI tokens this month" value={stats.ai_tokens_this_month} last />
        </Card>
      </>) : null}

      {admin && gcfg && ready ? (<>
        <SectionHeader title="Google API setup" />
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <IconWell name="key-outline" tone="brand" size={44} />
            <View style={{ flex: 1 }}>
              <Text style={[type.heading, { color: t.text }]}>{STATUS_LABEL[gcfg.status] ?? gcfg.status}</Text>
              <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{done} of {ready.items.length} approval steps done</Text>
            </View>
            <Badge label={gcfg.mode === "mock" ? "Sample data" : "Live"} tone={gcfg.mode === "mock" ? "rating" : "success"} />
          </View>
          <View style={{ marginTop: space.md, marginBottom: space.xs }}><ProgressBar value={ready.items.length ? done / ready.items.length : 0} /></View>
          <Pressable onPress={() => setSteps(!steps)} accessibilityRole="button" accessibilityState={{ expanded: steps }} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40 }}>
            <Text style={[type.label, { color: t.link }]}>{steps ? "Hide the steps" : "Show the steps"}</Text>
            <Ionicons name={steps ? "chevron-up" : "chevron-down"} size={16} color={t.link} />
          </Pressable>
          {steps && ready.items.map((i) => (
            <View key={i.key} style={{ flexDirection: "row", gap: space.sm, paddingVertical: 6, alignItems: "flex-start" }}>
              <Ionicons name={i.done ? "checkmark-circle" : "ellipse-outline"} size={20} color={i.done ? t.success : t.muted} accessibilityLabel={i.done ? "Done" : "Not done"} />
              <Text style={[type.body, { color: i.done ? t.muted : t.text, flex: 1 }]}>{i.label}{i.detail && !i.done ? ` (${i.detail.replace(/_/g, " ")})` : ""}</Text>
            </View>
          ))}
        </Card>
      </>) : null}

      </View>
    </ScrollView>
    </View>
  );
}
