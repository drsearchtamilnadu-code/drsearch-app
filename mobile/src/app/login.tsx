import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../lib/auth";
import { radius, space, type, useTheme } from "../lib/theme";
import { Button, Card, ErrorNotice, logo } from "../components/ui";

export default function Login() {
  const t = useTheme();
  const { signIn, signInDemo } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try { await signIn(email.trim(), password); router.replace("/"); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  const input = (name: string) => ({
    ...type.body, borderWidth: 1.5, borderColor: focus === name ? t.primary : t.border, backgroundColor: t.card,
    color: t.text, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: 14, marginTop: space.sm,
  });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.nav }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", paddingTop: 72, paddingBottom: space.xxl }}>
          <Image source={logo} style={{ width: 132, height: 132, borderRadius: 30 }} accessibilityLabel="DR.SEARCH Business Profile Manager logo" />
          <Text style={[type.display, { color: t.onNav, marginTop: space.lg }]}>DR.SEARCH</Text>
          <Text style={[type.label, { color: t.onNavMuted, marginTop: space.xs }]}>Business Profile Manager</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: t.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl }}>
          <Text style={[type.title, { color: t.text, marginBottom: space.lg }]}>Sign in</Text>
          <Card>
            <Text style={[type.label, { color: t.muted }]}>Email</Text>
            <TextInput style={input("email")} placeholder="you@business.in" placeholderTextColor={t.muted} autoCapitalize="none"
              keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail}
              onFocus={() => setFocus("email")} onBlur={() => setFocus(null)} />
            <Text style={[type.label, { color: t.muted, marginTop: space.lg }]}>Password</Text>
            <TextInput style={input("password")} placeholder="••••••••" placeholderTextColor={t.muted} secureTextEntry autoComplete="password"
              value={password} onChangeText={setPassword} onFocus={() => setFocus("password")} onBlur={() => setFocus(null)} />
            {error ? <View style={{ marginTop: space.lg }}><ErrorNotice text={error} /></View> : null}
            <View style={{ marginTop: space.xl }}>
              <Button title={busy ? "Signing in…" : "Sign in"} onPress={submit} disabled={busy || !email || !password} />
            </View>
          </Card>
          <Text style={[type.caption, { color: t.muted, marginTop: space.lg, textAlign: "center" }]}>
            Accounts are created by DR.SEARCH. Contact support to reset your password.
          </Text>
          <Text style={[type.heading, { color: t.text, marginTop: space.xl }]}>Explore the demo</Text>
          <Text style={[type.caption, { color: t.muted, marginTop: space.xs, marginBottom: space.md }]}>Sample data only. No Google account or server needed.</Text>
          <View style={{ gap: space.sm }}>
            {([["client", "As a client"], ["employee", "As an employee"], ["super_admin", "As the admin"]] as const).map(([role, label]) => (
              <Button key={role} title={label} variant="secondary" onPress={() => { signInDemo(role); router.replace("/"); }} />
            ))}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
