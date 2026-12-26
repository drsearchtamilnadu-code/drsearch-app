import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { radius, space, type, useTheme } from "../../lib/theme";
import { Badge, Card, Hero, IconWell, ProgressBar, SectionHeader, Stat, logo } from "../../components/ui";
import { FadeIn, useCountUp } from "../../lib/motion";

const STATUS_LABEL: Record<string, string> = {
  not_configured: "Not configured", approval_pending: "API approval pending", api_approved: "API approved",
  oauth_configured: "OAuth configured", connected: "Connected", authorization_expired: "Authorization expired",
  permission_revoked: "Permission revoked", api_error: "API error",
};

export default function Dashboard() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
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
  const big = useCountUp(admin ? stats?.active_clients : clients.length, 1000);
  const rv = useCountUp(stats?.reviews), rp = useCountUp(stats?.replies_published), lc = useCountUp(stats?.locations);

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: insets.top + space.lg, gap: space.lg, paddingBottom: space.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}>
      <FadeIn from="down" style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Image source={logo} style={{ width: 44, height: 44, borderRadius: 14 }} />
        <View style={{ flex: 1 }}>
          <Text style={[type.label, { color: t.muted }]}>{admin ? "DR.SEARCH Admin" : "DR.SEARCH Team"}</Text>
          <Text style={[type.title, { color: t.text, marginTop: 2 }]} numberOfLines={1}>Hi, {user?.fullName?.split(" ")[0]}</Text>
        </View>
      </FadeIn>

      <FadeIn delay={90} from="scale"><Hero>
        <Text style={[type.label, { color: t.onHeroMuted }]}>{admin ? "Active clients" : "Your clients"}</Text>
        <Text style={{ color: t.white, fontSize: 52, fontWeight: "800", letterSpacing: -1.5 }}>{big}</Text>
        {admin ? (
          <View style={{ flexDirection: "row", gap: space.xl, marginTop: space.xs }}>
            <View><Text style={[type.title, { color: t.white }]}>{rv}</Text><Text style={[type.caption, { color: t.onHeroMuted }]}>Reviews</Text></View>
            <View><Text style={[type.title, { color: t.white }]}>{rp}</Text><Text style={[type.caption, { color: t.onHeroMuted }]}>Replies sent</Text></View>
            <View><Text style={[type.title, { color: t.white }]}>{lc}</Text><Text style={[type.caption, { color: t.onHeroMuted }]}>Locations</Text></View>
          </View>
        ) : null}
        <Pressable onPress={() => router.push("/clients")} accessibilityRole="button" style={{ marginTop: space.lg, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6,
          backgroundColor: "#FFFFFF26", borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 9 }}>
          <Text style={[type.label, { color: t.white }]}>Open clients</Text>
          <Ionicons name="arrow-forward" size={16} color={t.white} />
        </Pressable>
      </Hero></FadeIn>

      {admin ? (
        <FadeIn delay={160} from="left"><Card onPress={() => router.push("/notify")} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <IconWell name="notifications-outline" tone="primary" size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[type.heading, { color: t.text }]}>Send notification</Text>
            <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>Message every client, or just one</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.muted} />
        </Card></FadeIn>
      ) : null}

      {admin && pending > 0 ? (
        <FadeIn delay={200} from="left"><Card onPress={() => router.push("/clients")} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <IconWell name="hourglass-outline" tone="attention" size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[type.heading, { color: t.text }]}>{pending} repl{pending === 1 ? "y" : "ies"} awaiting approval</Text>
            <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>Review the AI drafts before they go live</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.muted} />
        </Card></FadeIn>
      ) : null}

      {admin && gcfg && ready ? (<FadeIn delay={280} style={{ gap: space.lg }}>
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
          <View style={{ marginVertical: space.md }}><ProgressBar value={ready.items.length ? done / ready.items.length : 0} /></View>
          {ready.items.map((i) => (
            <View key={i.key} style={{ flexDirection: "row", gap: space.sm, paddingVertical: 6, alignItems: "flex-start" }}>
              <Ionicons name={i.done ? "checkmark-circle" : "ellipse-outline"} size={20} color={i.done ? t.success : t.muted} accessibilityLabel={i.done ? "Done" : "Not done"} />
              <Text style={[type.body, { color: i.done ? t.muted : t.text, flex: 1 }]}>{i.label}{i.detail && !i.done ? ` (${i.detail.replace(/_/g, " ")})` : ""}</Text>
            </View>
          ))}
        </Card>
      </FadeIn>) : null}

      {admin && stats ? (<FadeIn delay={360} style={{ gap: space.lg }}>
        <SectionHeader title="Overview" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
          <Stat icon="business-outline" label="Total clients" value={stats.total_clients} tone="brand" />
          <Stat icon="chatbubbles-outline" label="Reviews monitored" value={stats.reviews} />
          <Stat icon="checkmark-done-outline" label="Replies published" value={stats.replies_published} tone="success" />
          <Stat icon="sparkles-outline" label="AI tokens this month" value={stats.ai_tokens_this_month.toLocaleString("en-IN")} tone="rating" />
        </View>
      </FadeIn>) : null}
    </ScrollView>
  );
}
