import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useAuth } from "../lib/auth";
import { radius, shadow, space, type, useTheme } from "../lib/theme";
import { Button, ErrorNotice, Field, IconWell, logo, type IconName } from "../components/ui";

const DEMOS: readonly (readonly ["client" | "employee" | "super_admin", string, string, IconName])[] = [
  ["client", "Business owner", "See reviews, posts and insights", "storefront-outline"],
  ["employee", "DR.SEARCH team", "Draft and approve AI replies", "people-outline"],
  ["super_admin", "Admin", "Clients, staff and Google setup", "shield-checkmark-outline"],
];

export default function Login() {
  const t = useTheme();
  const { signIn, signInDemo } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
          <View style={{ position: "absolute", width: 260, height: 260, borderRadius: 130, backgroundColor: "#FFFFFF12", right: -90, top: -80 }} />
          <View style={{ position: "absolute", width: 160, height: 160, borderRadius: 80, backgroundColor: "#FFFFFF0D", left: -60, bottom: -40 }} />
          <Image source={logo} style={{ width: 76, height: 76, borderRadius: 22 }} accessibilityLabel="DR.SEARCH Business Profile Manager logo" />
          <Text style={[type.display, { color: t.white, marginTop: space.xl, fontSize: 32 }]}>Grow your business{"\n"}on Google</Text>
          <Text style={[type.body, { color: t.onHeroMuted, marginTop: space.sm }]}>Reviews, AI replies and posts for your Business Profile, in one place.</Text>
        </LinearGradient>

        <View style={{ flex: 1, marginTop: -40, backgroundColor: t.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl }}>
          <Text style={[type.title, { color: t.text }]}>Welcome back</Text>
          <Text style={[type.body, { color: t.muted, marginTop: 2, marginBottom: space.xl }]}>Sign in to your DR.SEARCH account</Text>
          <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="you@business.in" />
          <Field label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure placeholder="Your password" />
          {error ? <ErrorNotice text={error} /> : null}
          <Button title={busy ? "Signing in…" : "Sign in"} icon="arrow-forward" onPress={submit} disabled={busy || !email || !password} />
          <Text style={[type.caption, { color: t.muted, marginTop: space.md, textAlign: "center" }]}>
            Accounts are created by DR.SEARCH. Contact support to reset your password.
          </Text>

          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, marginVertical: space.xl }}>
            <View style={{ flex: 1, height: 1, backgroundColor: t.border }} />
            <Text style={[type.caption, { color: t.muted }]}>OR EXPLORE THE DEMO</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: t.border }} />
          </View>
          <View style={{ gap: space.sm }}>
            {DEMOS.map(([role, title, sub, icon]) => (
              <Pressable key={role} onPress={() => { signInDemo(role); router.replace("/"); }} accessibilityRole="button" accessibilityLabel={`Demo: ${title}`}
                style={({ pressed }) => [shadow, { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.lg,
                  backgroundColor: t.card, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                <IconWell name={icon} tone="brand" size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.heading, { color: t.text }]}>{title}</Text>
                  <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{sub}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={t.muted} />
              </Pressable>
            ))}
          </View>
          <Text style={[type.caption, { color: t.muted, marginTop: space.md, textAlign: "center" }]}>Sample data only. No Google account or server needed.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
