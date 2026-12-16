import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { Button } from "../components/ui";

export default function Login() {
  const t = useTheme();
  const { signIn } = useAuth();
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

  const input = { borderWidth: 1, borderColor: t.border, backgroundColor: t.card, color: t.text, borderRadius: 12, padding: 14, marginTop: 12 };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.bg, justifyContent: "center", padding: 24 }}>
      <Text style={{ color: t.text, fontSize: 32, fontWeight: "800", letterSpacing: 1 }}>DR.SEARCH</Text>
      <Text style={{ color: t.muted, marginTop: 4, marginBottom: 24 }}>Business Profile Manager</Text>
      <TextInput style={input} placeholder="Email" placeholderTextColor={t.muted} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={input} placeholder="Password" placeholderTextColor={t.muted} secureTextEntry value={password} onChangeText={setPassword} />
      {error ? <Text style={{ color: t.danger, marginTop: 12 }}>{error}</Text> : null}
      <View style={{ marginTop: 20 }}><Button title={busy ? "Signing in…" : "Sign in"} onPress={submit} disabled={busy || !email || !password} /></View>
      <Text style={{ color: t.muted, marginTop: 16, fontSize: 12 }}>Accounts are created by DR.SEARCH. Contact support to reset your password.</Text>
    </KeyboardAvoidingView>
  );
}
