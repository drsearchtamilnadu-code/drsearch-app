import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Button, ErrorNotice, Field, Notice } from "../../components/ui";

const EMPTY = { business_name: "", business_category: "", city: "", phone: "", website: "", description: "" };

export default function BusinessInfo() {
  const t = useTheme();
  const { user } = useAuth();
  const [f, setF] = useState(EMPTY);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useFocusEffect(useCallback(() => {
    api(`/clients/${user!.clientId}/business`).then((b) => setF(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, b[k] ?? ""])) as typeof EMPTY));
  }, [user]));
  const set = (k: keyof typeof EMPTY) => (v: string) => setF({ ...f, [k]: v });

  async function save() {
    setSaving(true); setMsg(null);
    try { await api(`/clients/${user!.clientId}/business`, { method: "PUT", body: f }); setMsg({ ok: true, text: "Saved." }); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setSaving(false); }
  }

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs }} keyboardShouldPersistTaps="handled">
      <Text style={[type.body, { color: t.muted, marginBottom: space.lg }]}>
        Used by the AI for replies, posts and keyword suggestions. Google profile fields sync only where the official API supports it.
      </Text>
      <Field label="Business name" value={f.business_name} onChangeText={set("business_name")} />
      <Field label="Business category" value={f.business_category} onChangeText={set("business_category")} placeholder="e.g. Dentist" />
      <Field label="City / target location" value={f.city} onChangeText={set("city")} placeholder="e.g. Madurai" />
      <Field label="Phone" value={f.phone} onChangeText={set("phone")} keyboardType="phone-pad" placeholder="+91 98765 43210" />
      <Field label="Website" value={f.website} onChangeText={set("website")} keyboardType="url" placeholder="https://" />
      <Field label="Business description" value={f.description} onChangeText={set("description")} multiline maxLength={750} hint={`${f.description.length} / 750`} />
      {msg ? (msg.ok ? <Notice tone="success" text={msg.text} /> : <ErrorNotice text={msg.text} />) : null}
      <View style={{ marginBottom: space.xxl }}><Button title={saving ? "Saving…" : "Save"} onPress={save} disabled={saving || f.business_name.trim().length < 2} /></View>
    </ScrollView>
  );
}
