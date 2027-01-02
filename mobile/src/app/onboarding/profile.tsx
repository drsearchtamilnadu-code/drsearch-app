import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, router } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { businessTitle, useBusinesses } from "../../lib/business";
import { palette, radius, space, type, useTheme } from "../../lib/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, ErrorNotice, Field, StatusBarShield } from "../../components/ui";
import { OnboardingHeader } from "../../components/OnboardingHeader";

/** Step 1 after Google sign-in: name, business and mobile number (saved on the customer record). */
export default function CreateAccount() {
  const t = useTheme();
  const { user, refresh, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(user?.fullName ?? "");
  const [business, setBusiness] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { current } = useBusinesses();
  // A business added from Google already has its name.
  useEffect(() => { if (current?.connected) setBusiness((v) => v || businessTitle(current)); }, [current]);
  if (!user) return <Redirect href="/login" />;
  const digits = phone.replace(/\D/g, "");
  const valid = name.trim().length >= 2 && business.trim().length >= 2 && /^[6-9]\d{9}$/.test(digits);

  async function save() {
    setBusy(true); setError("");
    try {
      await api("/account/profile", { method: "PUT", body: { fullName: name.trim(), businessName: business.trim(), city: city.trim(), phone: digits } });
      await refresh();
      router.replace("/onboarding/plan");
    } catch (e: any) { setError(e.message ?? "Couldn't save. Please try again."); }
    finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBarShield color={palette.royal} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom }} keyboardShouldPersistTaps="handled">
        <OnboardingHeader step={1} title="Create your account" subtitle={`Welcome${user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}! Tell us about your business.`} />
        <View style={{ flex: 1, padding: space.lg, paddingTop: space.xl }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: t.subtle, marginBottom: space.xl }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="logo-google" size={20} color={t.navActive} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.caption, { color: t.muted }]}>Signed in with Google</Text>
              <Text style={[type.label, { color: t.text }]} numberOfLines={1}>{user.email}</Text>
            </View>
            <Ionicons name="checkmark-circle" size={22} color={t.success} />
          </View>
          <Field label="Your name" icon="person-outline" value={name} onChangeText={setName} maxLength={80} placeholder="Full name" />
          <Field label="Business name" icon="storefront-outline" value={business} onChangeText={setBusiness} maxLength={120} placeholder="e.g. Sri Murugan Sweets" />
          <Field label="City (optional)" icon="location-outline" value={city} onChangeText={setCity} maxLength={80} placeholder="e.g. Madurai" />
          <Field label="Mobile number" icon="call-outline" prefix="+91" keyboardType="phone-pad" value={phone} onChangeText={(v) => setPhone(v.replace(/[^\d ]/g, ""))}
            maxLength={11} placeholder="98765 43210" hint="Saved to your account so our team can reach you on call or WhatsApp." />
          {error ? <ErrorNotice text={error} /> : null}
          <Button title={busy ? "Saving…" : "Continue"} icon="arrow-forward" onPress={save} disabled={busy || !valid} />
          <Pressable onPress={async () => { await signOut(); router.replace("/login"); }} accessibilityRole="button" style={{ alignSelf: "center", padding: space.md, marginTop: space.sm }}>
            <Text style={[type.label, { color: t.muted }]}>Use a different Google account</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
