import { useCallback, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect, type Href } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { connectAndChooseBusiness } from "../../lib/google";
import { palette, radius, space, type, useTheme } from "../../lib/theme";
import { planBadge } from "../../lib/plan";
import { Button, Card, Chips, MenuGroup, MenuRow, MockBanner, SectionHeader, Segmented, Stars, StatRow, type IconName, StatusBarShield } from "../../components/ui";
import { SpringPressable, useCountUp } from "../../lib/motion";
import { AllowNotificationsCard } from "../../components/AllowNotifications";
import { ShopHeader } from "../../components/ShopHeader";
import { WhatsAppCard } from "../../components/WhatsApp";

const RANGES = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] as const;
const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

export default function Home() {
  const t = useTheme();
  const { user } = useAuth();
  const cid = user!.clientId!;
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [loc, setLoc] = useState("all");
  const [d, setD] = useState<any>(null);
  const [biz, setBiz] = useState<any>(null);
  const [locations, setLocations] = useState<any[] | null>(null);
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
    await connectAndChooseBusiness();
  }

  const avg = d?.average_rating ? Number(d.average_rating) : 0;
  const avgShown = useCountUp(avg ? avg.toFixed(1) : null, 900);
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
      <ShopHeader title={biz?.business_name ?? " "} subtitle={greeting()} right={
        <Pressable onPress={() => router.push("/notifications")} accessibilityRole="button" accessibilityLabel="Notifications" hitSlop={6}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFFFFF1F", alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="notifications-outline" size={22} color={t.white} />
        </Pressable>} />

      <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.lg }}>
        {locations && !connected ? (
          <View style={{ gap: space.md, paddingVertical: space.sm }}>
            <Text style={[type.title, { color: t.text }]}>Connect your Google Business Profile</Text>
            <Text style={[type.body, { color: t.muted }]}>Then you can see your reviews, reply to them and publish posts from here. You sign in on Google's own page.</Text>
            <Button title="Connect Google" icon="link-outline" onPress={connect} />
          </View>
        ) : null}
        {connected ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.lg }} accessible
            accessibilityLabel={avg ? `Average rating ${avg.toFixed(1)} out of 5, from ${many(d?.total_reviews ?? 0, "review", "reviews")}` : "No rating yet"}>
            <Text style={{ fontFamily: type.display.fontFamily, fontSize: 68, lineHeight: 76, fontWeight: "700", letterSpacing: -2, color: t.text }}>{avgShown}</Text>
            <View style={{ flex: 1, gap: 4 }}>
              <Stars n={Math.round(avg)} size={24} showNumber={false} />
              <Text style={[type.body, { color: t.muted }]}>{avg ? `Average of ${many(d?.total_reviews ?? 0, "review", "reviews")}` : "No reviews yet"}</Text>
            </View>
          </View>
        ) : null}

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
          <SectionHeader title="Your results" />
          <Segmented options={RANGES} value={days} onChange={setDays} />
          {locations!.length > 1 ? <Chips options={[["all", "All locations"], ...locations!.map((l) => [l.id, l.title] as const)]} value={loc} onChange={setLoc} /> : null}
          <Card style={{ paddingVertical: space.xs }}>
            <StatRow icon="star-outline" label="New reviews" value={d?.reviews_in_period} />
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
