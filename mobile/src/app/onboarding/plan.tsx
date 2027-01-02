import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, router } from "expo-router";
import { api, isDemo } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { payWithGooglePlay, payWithRazorpay, waitForActive, type PayResult } from "../../lib/checkout";
import { priceLine, rupees, usePlanPrice } from "../../lib/price";
import { palette, radius, space, type, useTheme } from "../../lib/theme";
import { FadeIn, SpringPressable, stagger } from "../../lib/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, ErrorNotice, StatusBarShield, type IconName } from "../../components/ui";
import { businessTitle, useBusinesses } from "../../lib/business";
import { BusinessLogo } from "../../components/BusinessBar";
import { OnboardingHeader } from "../../components/OnboardingHeader";
import { WhatsAppCard } from "../../components/WhatsApp";

const FEATURES: [IconName, string][] = [
  ["star-outline", "All your Google reviews in one place"],
  ["sparkles-outline", "AI replies to reviews, approved by you"],
  ["megaphone-outline", "AI posts for your profile, with scheduling"],
  ["pricetags-outline", "Services and keyword suggestions"],
  ["people-outline", "Help from the DR.SEARCH AI team"],
];
type Method = "razorpay" | "play";

/** Step 2: the one DR.SEARCH plan (price from the server). Razorpay or Google Play; the dashboard opens once the server confirms. */
export default function ChoosePlan() {
  const t = useTheme();
  const { user, refresh, signOut } = useAuth();
  const { list, current, switchTo } = useBusinesses();
  const insets = useSafeAreaInsets();
  const price = usePlanPrice(true);
  const [method, setMethod] = useState<Method>("razorpay");
  const [play, setPlay] = useState<{ enabled: boolean; productId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ googlePlay: { enabled: boolean; productId: string } }>("/billing/options").then((o) => setPlay(o.googlePlay)).catch(() => {});
    api<{ subscription: any; confirming: boolean }>("/pay/status").then((s) => {
      if (s.subscription && ["active", "past_due"].includes(s.subscription.status)) done("active");
      else if (s.confirming) setConfirming(true);
    }).catch(() => {});
  }, []);
  if (!user) return <Redirect href="/login" />;
  const playOk = !!play?.enabled && (Platform.OS === "android" || isDemo());

  async function done(r: PayResult) {
    if (r === "cancelled") return;
    if (r === "confirming") { setConfirming(true); return; }
    await refresh();
    // An added business is already connected to Google, so its dashboard can open straight away.
    router.replace(current?.connected ? "/home" : "/onboarding/welcome");
  }
  async function pay() {
    setBusy(true); setError("");
    try { await done(method === "play" && play ? await payWithGooglePlay(play.productId, user!.id) : await payWithRazorpay(user!.phone, price)); }
    catch (e: any) { setError(e?.message ?? "Payment didn't go through. Please try again."); }
    finally { setBusy(false); }
  }
  /** Leaves this business without a plan for now. It stays in the list, where it can also be removed. */
  const paid = list.find((b) => b.id !== user.clientId && !b.needs_plan && b.status === "active");
  async function back() {
    setBusy(true); setError("");
    try { await switchTo(paid!.id); router.replace("/home"); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  async function checkAgain() {
    setBusy(true);
    try { await done(await waitForActive(4)); } finally { setBusy(false); }
  }

  const option = (m: Method, icon: IconName, title: string, sub: string, i: number) => {
    const on = method === m;
    return (
      <FadeIn key={m} delay={stagger(i, 80, 420)} from="left">
        <SpringPressable onPress={() => setMethod(m)} accessibilityRole="radio" accessibilityState={{ checked: on }} scaleTo={0.98}
          style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: t.card,
            borderWidth: 2, borderColor: on ? t.link : t.border }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: on ? t.tint(t.primary) : t.subtle, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name={icon} size={22} color={on ? t.primary : t.navActive} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[type.heading, { color: t.text }]}>{title}</Text>
            <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{sub}</Text>
          </View>
          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? t.primary : t.border, alignItems: "center", justifyContent: "center" }}>
            {on ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: t.primary }} /> : null}
          </View>
        </SpringPressable>
      </FadeIn>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
    <StatusBarShield color={palette.royal} />
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom }}>
      <OnboardingHeader step={2} title={current?.connected ? "Start a plan for this business" : "Start your plan"} subtitle="One plan covers one Google Business Profile, with everything included." />
      <View style={{ paddingTop: space.lg, paddingHorizontal: space.lg, gap: space.lg, paddingBottom: space.xxl }}>
        {current?.connected ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <BusinessLogo business={current} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={[type.heading, { color: t.text }]}>{businessTitle(current)}</Text>
              <Text numberOfLines={2} style={[type.caption, { color: t.muted }]}>{current.address ?? current.city ?? ""}</Text>
            </View>
          </View>
        ) : null}
        <View style={{ borderRadius: radius.lg, backgroundColor: t.card, borderWidth: 1, borderColor: t.border, padding: space.xl }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
            <Text style={{ fontFamily: type.display.fontFamily, color: t.text, fontSize: 52, lineHeight: 58, fontWeight: "700", letterSpacing: -1 }}>{price ? rupees(price.trial?.price ?? price.monthly) : "…"}</Text>
            <Text style={[type.body, { color: t.muted, marginBottom: 9, marginLeft: 6 }]}>{price?.trial ? `for a ${price.trial.days}-day trial` : "a month"}</Text>
          </View>
          {price?.trial ? <Text style={[type.heading, { color: t.text, marginTop: 2 }]}>Then {rupees(price.monthly)} a month</Text> : null}
          <Text style={[type.body, { color: t.muted, marginTop: 2 }]}>
            {price?.trial ? `After ${price.trial.days} days, ${rupees(price.monthly)} is taken automatically, then every month until you cancel. Cancel anytime under Profile, Your plan.` : "Renews every month. Cancel anytime under Profile, Your plan."}
          </Text>
          <View style={{ height: 1, backgroundColor: t.border, marginVertical: space.lg }} />
          <View style={{ gap: space.md }}>
            {FEATURES.map(([icon, text]) => (
              <View key={text} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                <Ionicons name={icon} size={22} color={t.navActive} />
                <Text style={[type.body, { color: t.text, flex: 1 }]}>{text}</Text>
              </View>
            ))}
          </View>
        </View>

        {confirming ? (
          <View style={{ padding: space.xl, borderRadius: radius.lg, backgroundColor: t.card, borderWidth: 1, borderColor: t.border, alignItems: "center", gap: space.md }}>
            <ActivityIndicator color={t.primary} size="large" />
            <Text style={[type.heading, { color: t.text, textAlign: "center" }]}>Confirming your payment</Text>
            <Text style={[type.body, { color: t.muted, textAlign: "center" }]}>This usually takes under a minute. Your dashboard opens as soon as it's confirmed.</Text>
            <Button title={busy ? "Checking…" : "Check again"} icon="refresh" variant="secondary" disabled={busy} onPress={checkAgain} />
          </View>
        ) : (
          <>
            <Text style={[type.title, { color: t.text, marginTop: space.sm }]}>Choose how to pay</Text>
            <View style={{ gap: space.sm }}>
              {option("razorpay", "flash-outline", "Razorpay", "UPI, cards, net banking and wallets", 0)}
              {playOk ? option("play", "logo-google-playstore", "Google Play", price?.trial ? "Google Play shows its own price. The trial is with Razorpay only." : "Pay with your Google Play account", 1) : null}
            </View>
            {error ? <ErrorNotice text={error} /> : null}
            <Button title={busy ? "Opening payment…" : method === "play" ? "Continue with Google Play" : price ? `Pay ${rupees(price.trial?.price ?? price.monthly)} and start` : "Pay and start"} icon="lock-closed" onPress={pay} disabled={busy} />
            {price?.trial && method === "razorpay" ? (
              <Text style={[type.label, { color: t.text, textAlign: "center" }]}>{priceLine(price)}</Text>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
              <Ionicons name="shield-checkmark-outline" size={14} color={t.muted} />
              <Text style={[type.caption, { color: t.muted, textAlign: "center" }]}>
                Secure payment by {method === "play" ? "Google Play" : "Razorpay"}. DR.SEARCH AI never sees your card details.
              </Text>
            </View>
          </>
        )}

        {paid ? <Button title={`Back to ${businessTitle(paid)}`} icon="swap-horizontal" variant="secondary" disabled={busy} onPress={back} /> : null}
        <WhatsAppCard title="Questions? Chat with us" message="Hi DR.SEARCH AI, I have a question about the plan." />
        <Pressable onPress={async () => { await signOut(); router.replace("/login"); }} accessibilityRole="button" style={{ alignSelf: "center", padding: space.md }}>
          <Text style={[type.label, { color: t.muted }]}>Sign out</Text>
        </Pressable>
      </View>
    </ScrollView>
    </View>
  );
}
