import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, router } from "expo-router";
import { api, isDemo } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { payWithGooglePlay, payWithRazorpay, waitForActive, type PayResult } from "../../lib/checkout";
import { palette, radius, shadow, space, type, useTheme } from "../../lib/theme";
import { FadeIn, SpringPressable, stagger } from "../../lib/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, ErrorNotice, StatusBarShield, type IconName } from "../../components/ui";
import { OnboardingHeader } from "../../components/OnboardingHeader";
import { WhatsAppCard } from "../../components/WhatsApp";

const FEATURES: [IconName, string][] = [
  ["star-outline", "All your Google reviews in one place"],
  ["sparkles-outline", "AI replies to reviews, approved by you"],
  ["megaphone-outline", "AI posts for your profile, with scheduling"],
  ["pricetags-outline", "Services and keyword suggestions"],
  ["people-outline", "Help from the DR.SEARCH team"],
];
type Method = "razorpay" | "play";

/** Step 2: the one DR.SEARCH plan (₹999 a month). Razorpay or Google Play; the dashboard opens once the server confirms. */
export default function ChoosePlan() {
  const t = useTheme();
  const { user, refresh, signOut } = useAuth();
  const insets = useSafeAreaInsets();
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
    router.replace("/onboarding/welcome");
  }
  async function pay() {
    setBusy(true); setError("");
    try { await done(method === "play" && play ? await payWithGooglePlay(play.productId, user!.id) : await payWithRazorpay(user!.phone)); }
    catch (e: any) { setError(e?.message ?? "Payment didn't go through. Please try again."); }
    finally { setBusy(false); }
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
            borderWidth: 2, borderColor: on ? t.primary : t.border }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: on ? t.tint(t.primary) : t.subtle, alignItems: "center", justifyContent: "center" }}>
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
      <OnboardingHeader step={2} title="Start your plan" subtitle="One simple plan with everything included." />
      <View style={{ marginTop: -36, paddingHorizontal: space.lg, gap: space.lg, paddingBottom: space.xxl }}>
        <FadeIn from="scale" delay={160}>
          <View style={[shadow, { borderRadius: radius.xl, backgroundColor: t.card, overflow: "hidden" }]}>
            <LinearGradient colors={[palette.navy, palette.royal]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: space.xl }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={[type.heading, { color: t.white }]}>DR.SEARCH Plan</Text>
                <View style={{ backgroundColor: palette.gold, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 }}>
                  <Text style={[type.caption, { color: palette.navy, fontWeight: "800" }]}>ALL INCLUDED</Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: space.md }}>
                <Text style={{ color: t.white, fontSize: 48, fontWeight: "800", letterSpacing: -1 }}>₹999</Text>
                <Text style={[type.body, { color: t.onHeroMuted, marginBottom: 10, marginLeft: 6 }]}>/ month</Text>
              </View>
              <Text style={[type.caption, { color: t.onHeroMuted }]}>Renews monthly · Cancel anytime</Text>
            </LinearGradient>
            <View style={{ padding: space.xl, gap: space.md }}>
              {FEATURES.map(([icon, text], i) => (
                <FadeIn key={text} delay={stagger(i, 60, 300)} from="left" style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                  <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: t.tint(t.success), alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name={icon} size={17} color={t.success} />
                  </View>
                  <Text style={[type.body, { color: t.text, flex: 1 }]}>{text}</Text>
                </FadeIn>
              ))}
            </View>
          </View>
        </FadeIn>

        {confirming ? (
          <View style={[shadow, { padding: space.xl, borderRadius: radius.lg, backgroundColor: t.card, alignItems: "center", gap: space.md }]}>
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
              {playOk ? option("play", "logo-google-playstore", "Google Play", "Pay with your Google Play account", 1) : null}
            </View>
            {error ? <ErrorNotice text={error} /> : null}
            <Button title={busy ? "Opening payment…" : "Pay ₹999 and start"} icon="lock-closed" onPress={pay} disabled={busy} />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
              <Ionicons name="shield-checkmark-outline" size={14} color={t.muted} />
              <Text style={[type.caption, { color: t.muted, textAlign: "center" }]}>
                Secure payment by {method === "play" ? "Google Play" : "Razorpay"}. DR.SEARCH never sees your card details.
              </Text>
            </View>
          </>
        )}

        <WhatsAppCard title="Questions? Chat with us" message="Hi DR.SEARCH, I have a question about the ₹999 plan." />
        <Pressable onPress={async () => { await signOut(); router.replace("/login"); }} accessibilityRole="button" style={{ alignSelf: "center", padding: space.md }}>
          <Text style={[type.label, { color: t.muted }]}>Sign out</Text>
        </Pressable>
      </View>
    </ScrollView>
    </View>
  );
}
