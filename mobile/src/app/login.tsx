import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useAuth } from "../lib/auth";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { priceLine, usePlanPrice } from "../lib/price";
import { LEGAL } from "../lib/api";
import { FONT, palette, radius, space, type, useTheme } from "../lib/theme";
import { Button, ErrorNotice, Field, StatusBarShield } from "../components/ui";
import { ShopHeader } from "../components/ShopHeader";
import Constants from "expo-constants";
import { SignInLoader, type SignInStage } from "../components/SignInLoader";
import { FadeIn, SpringPressable } from "../lib/motion";


// TEST APP ONLY ("DR.SEARCH Test" build): one-tap sign-ins so every screen can be tried without paying.
// The live app never shows these, and the live server refuses them. Remove before the app is finished.
const IS_TEST_APP = (Constants.expoConfig?.extra as { variant?: string } | undefined)?.variant === "staging";
const TEST_LOGINS = [
  ["super_admin", "Admin", "shield-checkmark-outline"],
  ["employee", "DR.SEARCH AI team", "people-outline"],
  ["client", "Business owner (no payment)", "storefront-outline"],
] as const;

export default function Login() {
  const t = useTheme();
  const { signIn, signInWithGoogle, signUpDemo, signInTest } = useAuth();
  const [testCode, setTestCode] = useState("");
  const [testBusy, setTestBusy] = useState<string | null>(null);
  async function testLogin(role: (typeof TEST_LOGINS)[number][0]) {
    setTestBusy(role); setError(null);
    try { await signInTest(role, testCode.trim() || undefined); router.replace("/"); }
    catch (e: any) { setError(e.message); }
    finally { setTestBusy(null); }
  }
  const insets = useSafeAreaInsets();
  const price = usePlanPrice(false);
  const [staff, setStaff] = useState(false);
  const [gBusy, setGBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [stage, setStage] = useState<SignInStage>("google");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
        <ShopHeader title="Your shop, looking its best on Google" subtitle="Reviews, replies and posts for your Business Profile, in one app." />
        <View style={{ flex: 1, padding: space.lg, paddingTop: space.xl }}>
          <SpringPressable onPress={google} disabled={gBusy} accessibilityRole="button" accessibilityLabel="Continue with Google" scaleTo={0.97}
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.md, minHeight: 58, borderRadius: radius.md, backgroundColor: t.primary, opacity: gBusy ? 0.6 : 1 }}>
            <Ionicons name="logo-google" size={22} color={t.onPrimary} />
            <Text style={[type.heading, { color: t.onPrimary, fontSize: 18 }]}>{gBusy ? (slow ? "Signing you in…" : "Opening Google…") : "Continue with Google"}</Text>
          </SpringPressable>
          {gBusy && slow ? (
            <Text style={[type.caption, { color: t.muted, marginTop: space.sm, textAlign: "center" }]}>
              Starting up the DR.SEARCH AI server. The first sign-in after a quiet spell can take up to a minute.
            </Text>
          ) : null}
          <Text style={[type.caption, { color: t.muted, marginTop: space.md, textAlign: "center" }]}>
            New here? This creates your account. By continuing you agree to our{" "}
            <Text style={{ color: t.link, fontWeight: "700" }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)}>Terms</Text> and{" "}
            <Text style={{ color: t.link, fontWeight: "700" }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>Privacy Policy</Text>.
          </Text>
          {error && !staff ? <View style={{ marginTop: space.md }}><ErrorNotice text={error} /></View> : null}

          <View style={{ marginTop: space.xxl, gap: space.lg }}>
            <Text style={[type.heading, { color: t.text }]}>What happens next</Text>
            {(["Add your mobile number", price ? `Start the plan: ${priceLine(price)}` : "Start your plan", "Connect your Google Business Profile"]).map((text, i) => (
              <View key={text} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.tint(t.electric), alignItems: "center", justifyContent: "center" }}>
                  <Text style={[type.label, { color: t.navActive }]}>{i + 1}</Text>
                </View>
                <Text style={[type.body, { color: t.text, flex: 1 }]}>{text}</Text>
              </View>
            ))}
          </View>

          {staff ? (
            <FadeIn from="down" distance={10} style={{ marginTop: space.xl }}>
              <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="you@business.in" />
              <Field label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure placeholder="Your password" />
              {error ? <ErrorNotice text={error} /> : null}
              <Button title={busy ? "Signing in…" : "Sign in"} icon="arrow-forward" onPress={submit} disabled={busy || !email || !password} variant="secondary" />
              <Text style={[type.caption, { color: t.muted, marginTop: space.md, textAlign: "center" }]}>For the DR.SEARCH AI team and accounts we set up for you.</Text>
            </FadeIn>
          ) : null}
          <View style={{ flex: 1 }} />
          {IS_TEST_APP ? (
            <View style={{ marginTop: space.xl, padding: space.md, borderRadius: radius.lg, borderWidth: 1.5, borderColor: palette.orange, borderStyle: "dashed", gap: space.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: palette.orange }}>
                  <Text style={{ color: palette.navy, fontFamily: FONT, fontSize: 12, fontWeight: "700" }}>Test app</Text>
                </View>
                <Text style={[type.label, { color: t.text }]}>Quick test logins</Text>
              </View>
              <Field label="Test code" icon="key-outline" value={testCode} onChangeText={setTestCode} secure placeholder="Needed with real Google data" />
              {TEST_LOGINS.map(([role, title, icon]) => (
                <SpringPressable key={role} onPress={() => testLogin(role)} disabled={!!testBusy} accessibilityRole="button" accessibilityLabel={`Test login: ${title}`}
                  style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: t.borderStrong, backgroundColor: t.card, opacity: testBusy && testBusy !== role ? 0.5 : 1 }}>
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
            <Text style={[type.caption, { color: t.muted }]}>{staff ? "Close team login" : "DR.SEARCH AI team login"}</Text>
          </Pressable>

        </View>
      </ScrollView>
      {gBusy ? <SignInLoader stage={stage} slow={slow} /> : null}
    </KeyboardAvoidingView>
  );
}
