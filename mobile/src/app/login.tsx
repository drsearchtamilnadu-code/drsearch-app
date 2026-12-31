import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useAuth } from "../lib/auth";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { LEGAL } from "../lib/api";
import { palette, radius, shadow, space, type, useTheme } from "../lib/theme";
import { Button, ErrorNotice, Field, StatusBarShield, logo } from "../components/ui";
import Constants from "expo-constants";
import { SignInLoader, type SignInStage } from "../components/SignInLoader";
import { FadeIn, SpringPressable, stagger, useLoop } from "../lib/motion";
import { Animated } from "react-native";


// TEST APP ONLY ("DR.SEARCH Test" build): one-tap sign-ins so every screen can be tried without paying.
// The live app never shows these, and the live server refuses them. Remove before the app is finished.
const IS_TEST_APP = (Constants.expoConfig?.extra as { variant?: string } | undefined)?.variant === "staging";
const TEST_LOGINS = [
  ["super_admin", "Admin", "shield-checkmark-outline"],
  ["employee", "DR.SEARCH team", "people-outline"],
  ["client", "Business owner (no payment)", "storefront-outline"],
] as const;

export default function Login() {
  const t = useTheme();
  const { signIn, signInWithGoogle, signUpDemo, signInTest } = useAuth();
  const [testBusy, setTestBusy] = useState<string | null>(null);
  async function testLogin(role: (typeof TEST_LOGINS)[number][0]) {
    setTestBusy(role); setError(null);
    try { await signInTest(role); router.replace("/"); }
    catch (e: any) { setError(e.message); }
    finally { setTestBusy(null); }
  }
  const insets = useSafeAreaInsets();
  const [staff, setStaff] = useState(false);
  const [gBusy, setGBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [stage, setStage] = useState<SignInStage>("google");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const a = useLoop(8000), b = useLoop(10000, 800);

  async function google() {
    setGBusy(true); setError(null); setSlow(false); setStage("google");
    // If the server was asleep, say so instead of leaving a silent wait.
    const timer = setTimeout(() => setSlow(true), 5000);
    try {
      // The web preview has no Google sign-in, so it shows the sign-up demo instead.
      if (Platform.OS === "web") {
        // Show the same loading steps the phone shows, at a readable pace.
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        await wait(1100); setStage("account"); await wait(1100); setStage("dashboard"); await wait(800);
        signUpDemo(); router.replace("/"); return;
      }
      if (await signInWithGoogle(setStage)) { setStage("dashboard"); router.replace("/"); }
    } catch (e: any) { setError(e.message); }
    finally { clearTimeout(timer); setGBusy(false); setSlow(false); }
  }

  async function submit() {
    setBusy(true); setError(null);
    try { await signIn(email.trim(), password); router.replace("/"); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBarShield color={palette.royal} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={t.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: 64, paddingBottom: 72, paddingHorizontal: space.xl, overflow: "hidden" }}>
          <Animated.View style={{ position: "absolute", width: 260, height: 260, borderRadius: 130, backgroundColor: "#FFFFFF12", right: -90, top: -80,
            transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, -24] }) }, { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }} />
          <Animated.View style={{ position: "absolute", width: 160, height: 160, borderRadius: 80, backgroundColor: "#FFFFFF0D", left: -60, bottom: -40,
            transform: [{ translateX: b.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }, { scale: b.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) }] }} />
          <FadeIn from="scale" distance={0}><Image source={logo} style={{ width: 76, height: 76, borderRadius: 22 }} accessibilityLabel="DR.SEARCH Business Profile Manager logo" /></FadeIn>
          <FadeIn delay={120}><Text style={[type.display, { color: t.white, marginTop: space.xl, fontSize: 32 }]}>Grow your business{"\n"}on Google</Text></FadeIn>
          <FadeIn delay={220}><Text style={[type.body, { color: t.onHeroMuted, marginTop: space.sm }]}>Reviews, AI replies and posts for your Business Profile, in one place.</Text></FadeIn>
        </LinearGradient>

        <FadeIn delay={260} distance={40} style={{ flex: 1, marginTop: -40, backgroundColor: t.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl }}>
          <Text style={[type.title, { color: t.text }]}>Get started</Text>
          <Text style={[type.body, { color: t.muted, marginTop: 2, marginBottom: space.xl }]}>New client? Sign up with Google in seconds.</Text>
          <SpringPressable onPress={google} disabled={gBusy} accessibilityRole="button" accessibilityLabel="Continue with Google" scaleTo={0.97}
            style={[shadow, { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.md, minHeight: 56, borderRadius: radius.pill,
              backgroundColor: t.card, borderWidth: 1.5, borderColor: t.border, opacity: gBusy ? 0.6 : 1 }]}>
            <Ionicons name="logo-google" size={22} color={t.primary} />
            <Text style={{ color: t.text, fontSize: 17, fontWeight: "700" }}>{gBusy ? (slow ? "Signing you in…" : "Opening Google…") : "Continue with Google"}</Text>
          </SpringPressable>
          {gBusy && slow ? (
            <Text style={[type.caption, { color: t.muted, marginTop: space.sm, textAlign: "center" }]}>
              Starting up the DR.SEARCH server. The first sign-in after a quiet spell can take up to a minute.
            </Text>
          ) : null}
          <Text style={[type.caption, { color: t.muted, marginTop: space.md, textAlign: "center" }]}>
            New to DR.SEARCH? We'll create your account. By continuing you agree to our{" "}
            <Text style={{ color: t.primary, fontWeight: "700" }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)}>Terms</Text> and{" "}
            <Text style={{ color: t.primary, fontWeight: "700" }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>Privacy Policy</Text>.
          </Text>
          {error && !staff ? <View style={{ marginTop: space.md }}><ErrorNotice text={error} /></View> : null}

          <View style={{ gap: space.md, marginTop: space.xxl }}>
            {([["call-outline", "Add your mobile number"], ["diamond-outline", "One plan, ₹999 a month"], ["speedometer-outline", "Your full dashboard, right away"]] as const).map(([icon, text], i) => (
              <FadeIn key={text} delay={stagger(i, 80, 400)} from="left" style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: t.subtle, alignItems: "center", justifyContent: "center" }}>
                  <Text style={[type.label, { color: t.navActive }]}>{i + 1}</Text>
                </View>
                <Ionicons name={icon} size={18} color={t.navActive} />
                <Text style={[type.body, { color: t.text, flex: 1 }]}>{text}</Text>
              </FadeIn>
            ))}
          </View>

          {staff ? (
            <FadeIn from="down" distance={10} style={{ marginTop: space.xl }}>
              <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="you@business.in" />
              <Field label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure placeholder="Your password" />
              {error ? <ErrorNotice text={error} /> : null}
              <Button title={busy ? "Signing in…" : "Sign in"} icon="arrow-forward" onPress={submit} disabled={busy || !email || !password} variant="secondary" />
              <Text style={[type.caption, { color: t.muted, marginTop: space.md, textAlign: "center" }]}>For the DR.SEARCH team and accounts we set up for you.</Text>
            </FadeIn>
          ) : null}
          <View style={{ flex: 1 }} />
          {IS_TEST_APP ? (
            <View style={{ marginTop: space.xl, padding: space.md, borderRadius: radius.lg, borderWidth: 1.5, borderColor: palette.orange, borderStyle: "dashed", gap: space.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: palette.orange }}>
                  <Text style={{ color: palette.white, fontSize: 11, fontWeight: "800" }}>TEST APP</Text>
                </View>
                <Text style={[type.label, { color: t.text }]}>Quick test logins</Text>
              </View>
              {TEST_LOGINS.map(([role, title, icon]) => (
                <SpringPressable key={role} onPress={() => testLogin(role)} disabled={!!testBusy} accessibilityRole="button" accessibilityLabel={`Test login: ${title}`}
                  style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: t.card, opacity: testBusy && testBusy !== role ? 0.5 : 1 }}>
                  <Ionicons name={icon} size={20} color={t.navActive} />
                  <Text style={[type.body, { color: t.text, flex: 1, fontWeight: "600" }]}>{testBusy === role ? "Signing in…" : title}</Text>
                  <Ionicons name="chevron-forward" size={16} color={t.muted} />
                </SpringPressable>
              ))}
              <Text style={[type.caption, { color: t.muted }]}>Test server only. Removed before the app is finished.</Text>
            </View>
          ) : null}

          {/* Small text link, not a button: staff, clients the team set up, and app-store reviewers sign in with email. */}
          <Pressable onPress={() => { setStaff(!staff); setError(null); }} accessibilityRole="button" accessibilityState={{ expanded: staff }}
            style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: space.md, marginTop: space.xl }}>
            <Text style={[type.caption, { color: t.muted }]}>{staff ? "Close team login" : "DR.SEARCH team login"}</Text>
          </Pressable>

        </FadeIn>
      </ScrollView>
      {gBusy ? <SignInLoader stage={stage} slow={slow} /> : null}
    </KeyboardAvoidingView>
  );
}
