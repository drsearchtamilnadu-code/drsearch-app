import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useTheme } from "../../lib/theme";
import { Card, Stat } from "../../components/ui";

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
  const [clients, setClients] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      setClients(await api<any[]>("/clients"));
      if (admin) { setStats(await api("/admin/stats")); setGcfg(await api("/admin/google-config")); }
    } finally { setRefreshing(false); }
  }, [admin]);
  useEffect(() => { load(); }, [load]);

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
      {admin && gcfg ? (
        <Card>
          <Text style={{ color: t.muted, fontSize: 12 }}>Google Business Profile API</Text>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: "700" }}>{STATUS_LABEL[gcfg.status] ?? gcfg.status}</Text>
          <Text style={{ color: t.muted, marginTop: 4 }}>Mode: {gcfg.mode === "mock" ? "Mock data (development)" : "Live"}</Text>
        </Card>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {admin && stats ? (<>
          <Stat label="Total clients" value={stats.total_clients} />
          <Stat label="Active clients" value={stats.active_clients} tone="success" />
          <Stat label="Locations" value={stats.locations} />
          <Stat label="Reviews monitored" value={stats.reviews} />
          <Stat label="Replies published" value={stats.replies_published} tone="success" />
          <Stat label="Pending approvals" value={stats.pending_approvals} tone="warning" />
          <Stat label="AI tokens this month" value={stats.ai_tokens_this_month.toLocaleString("en-IN")} />
        </>) : (
          <Stat label="Assigned clients" value={clients.length} />
        )}
      </View>
    </ScrollView>
  );
}
