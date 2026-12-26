import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useAuth } from "../lib/auth";
import * as WebBrowser from "expo-web-browser";
import { LEGAL } from "../lib/api";
import { radius, shadow, space, type, useTheme } from "../lib/theme";
import { Button, ErrorNotice, Field, IconWell, logo, type IconName } from "../components/ui";
import { FadeIn, SpringPressable, stagger, useLoop } from "../lib/motion";
import { Animated } from "react-native";

const DEMOS: readonly (readonly ["new" | "client" | "employee" | "super_admin", string, string, IconName])[] = [
  ["new", "New client sign-up", "Google sign-in, mobile number and ₹999 plan", "sparkles-outline"],
  ["client", "Business owner", "See reviews, posts and insights", "storefront-outline"],
  ["employee", "DR.SEARCH team", "Draft and approve AI replies", "people-outline"],
  ["super_admin", "Admin", "Clients, staff and Google setup", "shield-checkmark-outline"],
];

export default function Login() {
  const t = useTheme();
  const { signIn, signInDemo, signInWithGoogle, signUpDemo } = useAuth();
  const [staff, setStaff] = useState(false);
  const [gBusy, setGBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const a = useLoop(8000), b = useLoop(10000, 800);

  async function google() {
    setGBusy(true); setError(null);
    try {
      // The web preview has no Google sign-in, so it shows the sign-up demo instead.
      if (Platform.OS === "web") { signUpDemo(); router.replace("/"); return; }
      if (await signInWithGoogle()) router.replace("/");
    } catch (e: any) { setError(e.message); }
    finally { setGBusy(false); }
  }

  async function submit() {
    setBusy(true); setError(null);
    try { await signIn(email.trim(), password); router.replace("/"); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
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
          <Text style={[type.body, { color: t.muted, marginTop: 2, marginBottom: space.xl }]}>Sign in or create your account in seconds.</Text>
          <SpringPressable onPress={google} disabled={gBusy} accessibilityRole="button" accessibilityLabel="Continue with Google" scaleTo={0.97}
            style={[shadow, { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.md, minHeight: 56, borderRadius: radius.pill,
              backgroundColor: t.card, borderWidth: 1.5, borderColor: t.border, opacity: gBusy ? 0.6 : 1 }]}>
            <Ionicons name="logo-google" size={22} color={t.primary} />
            <Text style={{ color: t.text, fontSize: 17, fontWeight: "700" }}>{gBusy ? "Opening Google…" : "Continue with Google"}</Text>
          </SpringPressable>
          <Text style={[type.caption, { color: t.muted, marginTop: space.md, textAlign: "center" }]}>
            New to DR.SEARCH? We'll create your account. By continuing you agree to our{" "}
            <Text style={{ color: t.primary, fontWeight: "700" }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)}>Terms</Text> and{" "}
            <Text style={{ color: t.primary, fontWeight: "700" }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>Privacy Policy</Text>.
          </Text>
          {error && !staff ? <View style={{ marginTop: space.md }}><ErrorNotice text={error} /></View> : null}

          <Pressable onPress={() => { setStaff(!staff); setError(null); }} accessibilityRole="button" accessibilityState={{ expanded: staff }}
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 48, marginTop: space.lg }}>
            <Ionicons name="mail-outline" size={16} color={t.navActive} />
            <Text style={[type.label, { color: t.navActive }]}>{staff ? "Hide email sign-in" : "Sign in with email instead"}</Text>
            <Ionicons name={staff ? "chevron-up" : "chevron-down"} size={16} color={t.navActive} />
          </Pressable>
          {staff ? (
            <FadeIn from="down" distance={10}>
              <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="you@business.in" />
              <Field label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure placeholder="Your password" />
              {error ? <ErrorNotice text={error} /> : null}
              <Button title={busy ? "Signing in…" : "Sign in"} icon="arrow-forward" onPress={submit} disabled={busy || !email || !password} variant="secondary" />
              <Text style={[type.caption, { color: t.muted, marginTop: space.md, textAlign: "center" }]}>For the DR.SEARCH team and accounts we set up for you.</Text>
            </FadeIn>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, marginVertical: space.xl }}>
            <View style={{ flex: 1, height: 1, backgroundColor: t.border }} />
            <Text style={[type.caption, { color: t.muted }]}>OR EXPLORE THE DEMO</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: t.border }} />
          </View>
          <View style={{ gap: space.sm }}>
            {DEMOS.map(([role, title, sub, icon], i) => (
              <FadeIn key={role} delay={stagger(i, 90, 420)} from="left">
              <SpringPressable onPress={() => { if (role === "new") signUpDemo(); else signInDemo(role); router.replace("/"); }} accessibilityRole="button" accessibilityLabel={`Demo: ${title}`}
                style={[shadow, { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: t.card }]}>
                <IconWell name={icon} tone="brand" size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.heading, { color: t.text }]}>{title}</Text>
                  <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{sub}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={t.muted} />
              </SpringPressable>
              </FadeIn>
            ))}
          </View>
          <Text style={[type.caption, { color: t.muted, marginTop: space.md, textAlign: "center" }]}>Sample data only. No Google account or server needed.</Text>
        </FadeIn>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
