import { useCallback, useRef, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect, type Href } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useBusinesses } from "../../lib/business";
import { connectAndChooseBusiness } from "../../lib/google";
import { palette, radius, space, type, useTheme } from "../../lib/theme";
import { planBadge } from "../../lib/plan";
import { Button, Card, Chips, MenuGroup, MenuRow, MockBanner, SectionHeader, Segmented, StatRow, type IconName, StatusBarShield } from "../../components/ui";
import { SpringPressable } from "../../lib/motion";
import { AllowNotificationsCard } from "../../components/AllowNotifications";
import { BusinessBar } from "../../components/BusinessBar";
import { Dashboard, type Insights } from "../../components/Dashboard";
import { ShopHeader } from "../../components/ShopHeader";
import { WhatsAppCard } from "../../components/WhatsApp";

const RANGES = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] as const;
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

export default function Home() {
  const t = useTheme();
  const { user } = useAuth();
  const cid = user!.clientId!;
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [loc, setLoc] = useState("all");
  const [d, setD] = useState<any>(null);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [insightsFailed, setInsightsFailed] = useState(false);
  const latest = useRef("");
  const { reload } = useBusinesses();
  const [locations, setLocations] = useState<any[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const qs = `?days=${days}${loc !== "all" ? `&location=${loc}` : ""}`;
    latest.current = qs;
    setRefreshing(true);
    // Google's numbers can take a few seconds, so the rest of the screen doesn't wait for them.
    api<Insights>(`/clients/${cid}/insights${qs}`).then(async (r) => {
      if (latest.current !== qs) return;
      setInsights(r); setInsightsFailed(false);
      await reload(); // a logo or cover photo may have arrived
      if (r.first_reviews_read) { const dash = await api(`/clients/${cid}/dashboard${qs}`); if (latest.current === qs) setD(dash); }
    }).catch(() => { if (latest.current === qs) { setInsights(null); setInsightsFailed(true); } });
    try {
      const dashboard = () => api(`/clients/${cid}/dashboard${qs}`);
      const [dash, locs] = await Promise.all([dashboard(), api<any[]>(`/clients/${cid}/locations`)]);
      if (latest.current !== qs) return; // another period was chosen meanwhile
      setD(dash); setLocations(locs.filter((l) => l.is_managed));
    } catch (e: any) { Alert.alert("Could not load", e.message); }
    finally { setRefreshing(false); }
  }, [cid, days, loc, reload]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function connect() {
    await connectAndChooseBusiness();
  }

  const connected = !!locations?.length;
  const unanswered = d?.new_reviews ?? 0, low = d?.negative ?? 0, waiting = d?.awaiting_approval ?? 0;
  const todo = [
    low > 0 && { icon: "sad-outline", tone: "attention", label: many(low, "low rating", "low ratings"), note: "1 or 2 stars. Read what went wrong", to: { pathname: "/reviews", params: { show: "negative", at: `${Date.now()}` } } },
    unanswered > 0 && { icon: "chatbubble-ellipses-outline", tone: "brand", label: many(unanswered, "review without a reply", "reviews without a reply"), to: { pathname: "/reviews", params: { show: "pending", at: `${Date.now()}` } } },
    waiting > 0 && { icon: "sparkles-outline", tone: "brand", label: many(waiting, "AI reply waiting for approval", "AI replies waiting for approval"), to: { pathname: "/reviews", params: { show: "pending", at: `${Date.now()}` } } },
  ].filter(Boolean) as { icon: IconName; tone: "attention" | "brand"; label: string; note?: string; to: Href }[];

  const tile = (icon: IconName, title: string, text: string, to: Href, dark?: boolean) => (
    <View style={{ flex: 1 }}>
      <SpringPressable onPress={() => router.push(to)} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`} scaleTo={0.97}
        style={{ minHeight: 168, padding: space.lg, borderRadius: radius.lg, justifyContent: "space-between", backgroundColor: dark ? palette.royal : t.card, borderWidth: 1, borderColor: dark ? palette.royal : t.border }}>
        <Ionicons name={icon} size={34} color={dark ? palette.gold : t.navActive} />
        <View>
          <Text style={[type.heading, { color: dark ? t.white : t.text, lineHeight: 21 }]}>{title}</Text>
          <Text style={[type.caption, { color: dark ? t.onHeroMuted : t.muted, marginTop: 3 }]}>{text}</Text>
        </View>
      </SpringPressable>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
    <StatusBarShield color={palette.royal} />
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ paddingBottom: space.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}>
      <ShopHeader lead={<BusinessBar dark />} />

      <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.lg }}>
        {locations && !connected ? (
          <View style={{ gap: space.md, paddingVertical: space.sm }}>
            <Text style={[type.title, { color: t.text }]}>Connect your Google Business Profile</Text>
            <Text style={[type.body, { color: t.muted }]}>Then you can see your reviews, reply to them and publish posts from here. You sign in on Google's own page.</Text>
            <Button title="Connect Google" icon="link-outline" onPress={connect} />
          </View>
        ) : null}
        {connected ? (<>
          <SectionHeader title="Dashboard" />
          <Segmented options={RANGES} value={days} onChange={(v) => { setDays(v); setInsights(null); }} />
          {locations!.length > 1 ? <Chips options={[["all", "All locations"], ...locations!.map((l) => [l.id, l.title] as const)]} value={loc} onChange={(v) => { setLoc(v); setInsights(null); }} /> : null}
          <Dashboard data={insights} failed={insightsFailed} summary={d} />
        </>) : null}

        {d?.includes_mock_data || locations?.some((l) => l.is_mock) ? <MockBanner /> : null}
        <AllowNotificationsCard dismissible />

        {connected && d ? (<>
          <SectionHeader title="To do" />
          <MenuGroup>
            {todo.length ? todo.map((x, i) => <MenuRow key={x.label} icon={x.icon} tone={x.tone} label={x.label} note={x.note} onPress={() => router.push(x.to)} last={i === todo.length - 1} />)
              : <MenuRow icon="checkmark" tone="success" label="You're all caught up" note={d.total_reviews ? "Every review has a reply" : "New reviews will show up here"} last />}
          </MenuGroup>
        </>) : null}

        <SectionHeader title="Grow your business" />
        <View style={{ flexDirection: "row", gap: space.md }}>
          {tile("qr-code", "Get more reviews", "Show or share your QR code", "/get-reviews", true)}
          {tile("megaphone", "Write a post", "AI drafts it, you check it", "/post-editor")}
        </View>
        <MenuGroup>
          <MenuRow icon="search-outline" label="Services and keywords" note="Help people find you on Google" onPress={() => router.push("/services")} />
          <MenuRow icon="flash-outline" label="Reply automation" note="Let AI answer reviews for you" onPress={() => router.push("/automation")} last />
        </MenuGroup>

        {connected ? (<>
          <SectionHeader title={`Your work in the last ${days} days`} />
          <Card style={{ paddingVertical: space.xs }}>
            <StatRow icon="sparkles-outline" label="AI replies" value={d?.ai_replies} />
            <StatRow icon="megaphone-outline" label="Published posts" value={d?.published_posts} />
            <StatRow icon="time-outline" label="Scheduled posts" value={d?.scheduled_posts} last />
          </Card>
        </>) : null}

        <SectionHeader title="Plan and help" />
        <MenuGroup>
          <MenuRow icon="card-outline" label={d?.subscription?.plan_name ? `${d.subscription.plan_name} plan` : "Your plan"} badge={d ? planBadge(d.subscription).label : undefined} badgeTone={planBadge(d?.subscription).tone}
            onPress={() => router.push("/billing")} last />
        </MenuGroup>
        <WhatsAppCard title="Need help?" subtitle="Chat with the DR.SEARCH AI team" />
      </View>
    </ScrollView>
    </View>
  );
}
