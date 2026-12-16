import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Badge, Card, Stat } from "../../components/ui";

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

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, gap: space.md }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}>
      {admin && gcfg ? (
        <Card>
          <Text style={[type.caption, { color: t.muted }]}>Google Business Profile API</Text>
          <Text style={[type.title, { color: t.text, marginTop: space.xs }]}>{STATUS_LABEL[gcfg.status] ?? gcfg.status}</Text>
          <View style={{ marginTop: space.sm }}><Badge label={gcfg.mode === "mock" ? "Mock data (development)" : "Live"} tone={gcfg.mode === "mock" ? "rating" : "success"} /></View>
        </Card>
      ) : null}
      {admin && ready ? (
        <Card>
          <Text style={[type.heading, { color: t.text }]}>Google API approval readiness</Text>
          <Text style={[type.caption, { color: t.muted, marginTop: space.xs, marginBottom: space.sm }]}>
            {ready.items.filter((i) => i.done).length} of {ready.items.length} done
          </Text>
          {ready.items.map((i) => (
            <View key={i.key} style={{ flexDirection: "row", gap: space.sm, paddingVertical: 6 }}>
              <Text style={{ color: i.done ? t.success : t.muted, fontSize: 16, width: 20 }} accessibilityLabel={i.done ? "Done" : "Not done"}>{i.done ? "✓" : "○"}</Text>
              <Text style={[type.body, { color: t.text, flex: 1 }]}>{i.label}{i.detail && !i.done ? ` (${i.detail.replace(/_/g, " ")})` : ""}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
        {admin && stats ? (<>
          <Stat label="Total clients" value={stats.total_clients} />
          <Stat label="Active clients" value={stats.active_clients} tone="success" />
          <Stat label="Locations" value={stats.locations} />
          <Stat label="Reviews monitored" value={stats.reviews} />
          <Stat label="Replies published" value={stats.replies_published} tone="success" />
          <Stat label="Pending approvals" value={stats.pending_approvals} tone="attention" />
          <Stat label="AI tokens this month" value={stats.ai_tokens_this_month.toLocaleString("en-IN")} />
        </>) : (
          <Stat label="Assigned clients" value={clients.length} />
        )}
      </View>
    </ScrollView>
  );
}
