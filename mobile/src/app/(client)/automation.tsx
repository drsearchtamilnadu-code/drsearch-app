import { useCallback, useState } from "react";
import { ScrollView, Switch, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Button, Card, Segmented, ErrorNotice, Field, Notice } from "../../components/ui";

export default function Automation() {
  const t = useTheme();
  const { user } = useAuth();
  const [s, setS] = useState<any>(null);
  const [phrases, setPhrases] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useFocusEffect(useCallback(() => {
    api(`/clients/${user!.clientId}/reply-settings`).then((x) => { setS(x); setPhrases((x.restricted_phrases ?? []).join(", ")); });
  }, [user]));
  if (!s) return null;

  const toggle = (k: string, label: string, hint?: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: space.md, borderTopWidth: 1, borderTopColor: t.border }}>
      <View style={{ flex: 1, paddingRight: space.md }}>
        <Text style={[type.body, { color: t.text, fontWeight: "600" }]}>{label}</Text>
        {hint ? <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{hint}</Text> : null}
      </View>
      <Switch value={!!s[k]} onValueChange={(v) => setS({ ...s, [k]: v })} trackColor={{ true: t.primary, false: t.border }} thumbColor={t.white} accessibilityLabel={label} />
    </View>
  );

  async function save() {
    setMsg(null);
    try {
      const body = { ...s, max_length: Number(s.max_length) || 600, restricted_phrases: phrases.split(",").map((p) => p.trim()).filter(Boolean) };
      for (const k of ["client_id", "updated_at"]) delete body[k];
      await api(`/clients/${user!.clientId}/reply-settings`, { method: "PUT", body });
      setMsg({ ok: true, text: "Saved." });
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
  }

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }} keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={[type.heading, { color: t.text, marginBottom: space.sm }]}>Automatic replies</Text>
        {toggle("auto_reply", "Publish AI replies automatically", "Only when every safety check passes")}
        {toggle("reply_positive", "Positive reviews (4 and 5 stars)")}
        {toggle("reply_neutral", "Neutral reviews (3 stars)")}
        {toggle("reply_negative", "Negative reviews (1 and 2 stars)", "These are always held for your approval")}
        {toggle("approval_for_sensitive", "Hold sensitive reviews for approval", "Complaints, allegations and personal details")}
      </Card>
      <Card>
        <Text style={[type.label, { color: t.text, marginBottom: space.sm }]}>Reply language</Text>
        <Segmented options={[["en", "English"], ["ta", "தமிழ் Tamil"]] as const} value={s.language} onChange={(v) => setS({ ...s, language: v })} />
        <Text style={[type.label, { color: t.text, marginTop: space.lg, marginBottom: space.sm }]}>Tone</Text>
        <Segmented options={[["friendly", "Friendly"], ["professional", "Professional"], ["warm", "Warm"]] as const} value={s.tone} onChange={(v) => setS({ ...s, tone: v })} />
        <View style={{ height: space.lg }} />
        <Field label="Maximum reply length (characters)" value={String(s.max_length)} onChangeText={(v) => setS({ ...s, max_length: v.replace(/\D/g, "") })} keyboardType="phone-pad" />
        <Field label="Instructions for the AI" value={s.business_instructions} onChangeText={(v) => setS({ ...s, business_instructions: v })} multiline maxLength={2000}
          placeholder="e.g. Sign replies as Team Smile Dental. Mention free parking when relevant." />
        <Field label="Phrases never to use" value={phrases} onChangeText={setPhrases} placeholder="Separate with commas" />
      </Card>
      {msg ? (msg.ok ? <Notice tone="success" text={msg.text} /> : <ErrorNotice text={msg.text} />) : null}
      <View style={{ marginBottom: space.xxl }}><Button icon="checkmark" title="Save settings" onPress={save} /></View>
    </ScrollView>
  );
}
