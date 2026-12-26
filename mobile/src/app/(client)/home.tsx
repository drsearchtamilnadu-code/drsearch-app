import { useCallback, useState } from "react";
import { Alert, Image, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect, type Href } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { connectGoogle } from "../../lib/google";
import { radius, shadow, space, type, useTheme } from "../../lib/theme";
import { planBadge } from "../../lib/plan";
import { Badge, Card, Chips, Hero, IconWell, MockBanner, SectionHeader, Stars, Stat, logo, type IconName } from "../../components/ui";
import { FadeIn, SpringPressable, useCountUp } from "../../lib/motion";
import { AllowNotificationsCard } from "../../components/AllowNotifications";
import { WhatsAppCard } from "../../components/WhatsApp";

const RANGES = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] as const;
const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

export default function Home() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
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

  const avg = d?.average_rating ? Number(d.average_rating) : 0;
  const avgShown = useCountUp(avg ? avg.toFixed(1) : null, 1100);
  const reviewsShown = useCountUp(d?.reviews_in_period), newShown = useCountUp(d?.new_reviews), locShown = useCountUp(d?.locations);
  const attention = (d?.awaiting_approval ?? 0) + (d?.negative ?? 0);
  const action = (icon: IconName, label: string, to: Href, i: number) => (
    <FadeIn key={label} from="scale" delay={180 + i * 70} style={{ flex: 1 }}>
      <SpringPressable onPress={() => router.push(to)} accessibilityRole="button" scaleTo={0.88} style={{ alignItems: "center", gap: space.xs }}>
        <View style={[shadow, { width: 56, height: 56, borderRadius: 18, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }]}>
          <Ionicons name={icon} size={24} color={t.navActive} />
        </View>
        <Text style={[type.caption, { color: t.text, fontWeight: "700" }]}>{label}</Text>
      </SpringPressable>
    </FadeIn>
  );

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: insets.top + space.lg, gap: space.lg, paddingBottom: space.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}>
      <FadeIn from="down" style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Text style={[type.label, { color: t.muted }]}>{greeting()} 👋</Text>
          <Text style={[type.title, { color: t.text, marginTop: 2 }]} numberOfLines={1}>{biz?.business_name ?? " "}</Text>
        </View>
        <Pressable onPress={() => router.push("/profile")} accessibilityRole="button" accessibilityLabel="Profile">
          <Image source={logo} style={{ width: 44, height: 44, borderRadius: 14 }} />
        </Pressable>
      </FadeIn>
      <FadeIn delay={90} from="scale">

      {locations.length === 0 ? (
        <Hero>
          <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: "#FFFFFF26", alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="link-outline" size={26} color={t.white} />
          </View>
          <Text style={[type.title, { color: t.white, marginTop: space.lg }]}>Connect your Business Profile</Text>
          <Text style={[type.body, { color: t.onHeroMuted, marginTop: space.xs, marginBottom: space.xl }]}>
            See reviews, publish replies and schedule posts. You sign in on Google's own page.
          </Text>
          <Pressable onPress={connect} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: t.white, borderRadius: radius.pill, paddingVertical: 14,
            alignItems: "center", flexDirection: "row", justifyContent: "center", gap: space.sm, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
            <Text style={{ color: t.royal, fontSize: 17, fontWeight: "800" }}>Connect now</Text>
            <Ionicons name="arrow-forward" size={18} color={t.royal} />
          </Pressable>
        </Hero>
      ) : (
        <Hero>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
            <Text style={[type.label, { color: t.onHeroMuted }]}>Average rating</Text>
            <View style={{ backgroundColor: "#FFFFFF26", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={[type.caption, { color: t.white, fontWeight: "700" }]}>Last {days} days</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.md, marginTop: space.xs }}>
            <Text style={{ color: t.white, fontSize: 52, fontWeight: "800", letterSpacing: -1.5 }}>{avgShown}</Text>
            <View style={{ paddingBottom: 12 }}><Stars n={Math.round(avg)} size={18} showNumber={false} /></View>
          </View>
          <View style={{ flexDirection: "row", gap: space.xl, marginTop: space.md }}>
            <View><Text style={[type.title, { color: t.white }]}>{reviewsShown}</Text><Text style={[type.caption, { color: t.onHeroMuted }]}>Reviews</Text></View>
            <View><Text style={[type.title, { color: t.white }]}>{newShown}</Text><Text style={[type.caption, { color: t.onHeroMuted }]}>Unanswered</Text></View>
            <View><Text style={[type.title, { color: t.white }]}>{locShown}</Text><Text style={[type.caption, { color: t.onHeroMuted }]}>Locations</Text></View>
          </View>
        </Hero>
      )}
      </FadeIn>

      <AllowNotificationsCard dismissible />

      {d?.includes_mock_data || locations.some((l) => l.is_mock) ? <MockBanner /> : null}

      <View style={{ flexDirection: "row" }}>
        {action("chatbubbles-outline", "Reviews", "/reviews", 0)}
        {action("create-outline", "New post", "/post-editor", 1)}
        {action("pricetags-outline", "Services", "/services", 2)}
        {action("flash-outline", "Automation", "/automation", 3)}
      </View>

      {attention > 0 ? (
        <FadeIn delay={420} from="left"><Card onPress={() => router.push("/reviews")} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <IconWell name="alert-circle-outline" tone="attention" size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[type.heading, { color: t.text }]}>Needs your attention</Text>
            <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>
              {d?.negative ?? 0} negative review{d?.negative === 1 ? "" : "s"} · {d?.awaiting_approval ?? 0} repl{d?.awaiting_approval === 1 ? "y" : "ies"} awaiting approval
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.muted} />
        </Card></FadeIn>
      ) : null}

      <FadeIn delay={480} style={{ gap: space.lg }}>
      <SectionHeader title="Performance" />
      <Chips options={RANGES} value={days} onChange={setDays} />
      {locations.length > 1 ? <Chips options={[["all", "All locations"], ...locations.map((l) => [l.id, l.title] as const)]} value={loc} onChange={setLoc} /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
        <Stat icon="sparkles-outline" label="AI replies" value={d?.ai_replies} />
        <Stat icon="thumbs-down-outline" label="Negative reviews" value={d?.negative} tone="attention" />
        <Stat icon="time-outline" label="Scheduled posts" value={d?.scheduled_posts} tone="rating" />
        <Stat icon="checkmark-done-outline" label="Published posts" value={d?.published_posts} tone="success" />
      </View>
      </FadeIn>

      <FadeIn delay={560} style={{ gap: space.lg }}>
      <SectionHeader title="Your plan" action="Details" onAction={() => router.push("/billing")} />
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <IconWell name="diamond-outline" tone="brand" size={44} />
        <View style={{ flex: 1 }}>
          <Text style={[type.heading, { color: t.text }]}>{d?.subscription?.plan_name ?? "No plan yet"}</Text>
          <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>Internal statistics · not Google data</Text>
        </View>
        <Badge {...planBadge(d?.subscription)} />
      </Card>
      </FadeIn>
      <FadeIn delay={640}>
        <WhatsAppCard title="Need help? Chat with us" subtitle="DR.SEARCH team on WhatsApp" />
      </FadeIn>
    </ScrollView>
  );
}
