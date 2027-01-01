import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as WebBrowser from "expo-web-browser";
import { api, LEGAL } from "../lib/api";
import { useAuth } from "../lib/auth";
import { palette, space, type, useTheme } from "../lib/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Card, ErrorNotice, Field, Notice, StatusBarShield } from "../components/ui";

/** In-app account deletion (Google Play requirement). Asks for the password, then a second confirm. */
export default function DeleteAccount() {
  const t = useTheme();
  const { user, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [password, setPassword] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const client = user?.role === "client";
  const owner = user?.role === "super_admin";

  const del = async () => {
    setBusy(true); setError("");
    try {
      await api("/account/delete", { method: "POST", body: user?.google ? { confirm: password.trim().toUpperCase() } : { password } });
      await signOut();
      router.replace("/login");
    } catch (e) {
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : "Couldn't reach the server. Check your connection and try again.");
      setConfirming(false);
    } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
    <StatusBarShield />
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.xl, gap: space.lg }}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={{ flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44 }}>
        <Ionicons name="chevron-back" size={22} color={t.navActive} />
        <Text style={[type.label, { color: t.navActive }]}>Back</Text>
      </Pressable>
      <Text style={[type.display, { color: t.text, fontSize: 26 }]}>Delete account</Text>
      <Card>
        <Text style={[type.body, { color: t.text }]}>
          {client
            ? "This permanently deletes your DR.SEARCH AI account and your business workspace: the Google connection, synced locations and reviews, replies, posts, keywords and services."
            : "This permanently deletes your DR.SEARCH AI staff account. Client businesses are not affected."}
        </Text>
        <Text style={[type.caption, { color: t.muted, marginTop: space.sm }]}>
          Anything already published on Google stays on your Google Business Profile. Backups are cleared within 30 days.
        </Text>
      </Card>
      {owner ? (
        <Notice tone="attention" icon="information-circle-outline" text="The owner account can't be deleted from the app, because it runs the service for every client. Use the web form to ask us." />
      ) : (
        <>
          {user?.google
            ? <Field label='Type DELETE to confirm' value={password} onChangeText={setPassword} icon="alert-circle-outline" placeholder="DELETE" />
            : <Field label="Your password" value={password} onChangeText={setPassword} secure icon="lock-closed-outline" />}
          {error ? <ErrorNotice text={error} /> : null}
          {!confirming ? (
            <Button title="Delete my account" icon="trash-outline" disabled={(user?.google ? password.trim().toUpperCase() !== "DELETE" : !password) || busy} onPress={() => setConfirming(true)} />
          ) : (
            <Card style={{ gap: space.md, borderWidth: 2, borderColor: palette.orange }}>
              <Text style={[type.heading, { color: t.text }]}>Delete forever?</Text>
              <Text style={[type.body, { color: t.muted }]}>This can't be undone.</Text>
              <Button title={busy ? "Deleting…" : "Yes, delete my account"} icon="trash" disabled={busy} onPress={del} />
              <Button title="Keep my account" variant="secondary" disabled={busy} onPress={() => setConfirming(false)} />
            </Card>
          )}
        </>
      )}
      <Button title="Delete on the web instead" icon="open-outline" variant="ghost" onPress={() => WebBrowser.openBrowserAsync(LEGAL.deleteAccount)} />
    </ScrollView>
    </View>
  );
}
