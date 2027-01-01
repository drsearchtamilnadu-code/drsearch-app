import { useCallback, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, useFocusEffect } from "expo-router";
import { api, ApiError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Badge, Button, Card, Segmented, ErrorNotice, Field, Notice, SectionHeader } from "../../components/ui";

const TITLE_MAX = 60, BODY_MAX = 500;
const phones = (n: number) => `${n} phone${n === 1 ? "" : "s"}`;
/** What the push service's error codes mean for the admin. */
const REASON: Record<string, string> = {
  DeviceNotRegistered: "the app was removed from the phone", InvalidCredentials: "the Firebase key in Expo is missing or wrong",
  MismatchSenderId: "the Firebase key belongs to another project", MessageRateExceeded: "too many messages at once, try again later",
};
const newRequestId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Admin: write a message and send it to every client, or to one. */
export default function Notify() {
  const t = useTheme();
  const { user } = useAuth();
  const admin = user?.role === "super_admin";
  const [clients, setClients] = useState<any[]>([]);
  const [info, setInfo] = useState<{ phonesByClient: Record<string, number>; sent: any[] } | null>(null);
  const [to, setTo] = useState<"all" | "one">("all");
  const [clientId, setClientId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  // Kept until a send succeeds, so pressing Send again after a lost connection can't notify people twice.
  const request = useRef({ id: newRequestId(), content: "" });

  const load = useCallback(async () => {
    if (!admin) return;
    try {
      const [c, i] = await Promise.all([api<any[]>("/clients"), api("/admin/notifications")]);
      setClients(c.filter((x) => x.status === "active")); setInfo(i);
    } catch (e: any) { setError(e.message ?? "Could not load. Please try again."); }
  }, [admin]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  if (!admin) return <Redirect href="/dashboard" />;

  const count = to === "all" ? Object.values(info?.phonesByClient ?? {}).reduce((a, b) => a + b, 0) : clientId ? info?.phonesByClient[clientId] ?? 0 : 0;
  const name = to === "all" ? "all clients" : clients.find((c) => c.id === clientId)?.business_name ?? "";
  const ready = !!info && count > 0 && title.trim().length > 0 && body.trim().length > 0;

  async function send() {
    setBusy(true); setError(""); setDone("");
    const message = { clientId: to === "all" ? null : clientId, title: title.trim(), body: body.trim() };
    const content = JSON.stringify(message);
    if (request.current.content !== content) request.current = { id: newRequestId(), content };
    try {
      const r = await api("/admin/notifications", { method: "POST", body: { ...message, requestId: request.current.id } });
      request.current = { id: newRequestId(), content: "" };
      if (r.sent > 0) { setDone(`Sent to ${phones(r.sent)}.${r.failed ? ` ${phones(r.failed)} could not be reached.` : ""}`); setTitle(""); setBody(""); }
      else setError(`It could not be sent: ${REASON[r.error] ?? r.error ?? "no phones to send to"}.`);
      await load();
    } catch (e: any) { setError(e instanceof ApiError ? e.message : "The connection was lost. Press Send again: nobody will get it twice."); }
    finally { setBusy(false); }
  }
  function confirm() {
    if (Platform.OS === "web") return void send(); // browser preview: no native confirm dialog
    Alert.alert("Send now?", `"${title.trim()}" will go to ${name} (${phones(count)}). It can't be taken back.`,
      [{ text: "Cancel", style: "cancel" }, { text: "Send", onPress: send }]);
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Card>
          <Text style={[type.label, { color: t.text }]}>Send to</Text>
          <View style={{ height: space.sm }} /><Segmented options={[["all", "Everyone"], ["one", "One client"]] as const} value={to} onChange={(v) => { setTo(v); setDone(""); }} />
          {to === "one" ? (
            <View style={{ marginTop: space.sm }}>
              {clients.map((c) => {
                const n = info?.phonesByClient[c.id] ?? 0, on = c.id === clientId;
                return (
                  <Pressable key={c.id} onPress={() => setClientId(c.id)} disabled={!n} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !n }}
                    style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48, opacity: n ? 1 : 0.6 }}>
                    <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={22} color={on ? t.primary : t.muted} />
                    <Text style={[type.body, { color: t.text, flex: 1 }]} numberOfLines={1}>{c.business_name}</Text>
                    <Text style={[type.caption, { color: t.muted }]}>{n ? phones(n) : "Not allowed yet"}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {info && to === "all" ? <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>
            {count ? `${phones(count)} will get this.` : "No client has allowed notifications yet."}</Text> : null}
        </Card>
        <Card>
          <Field label="Title" value={title} onChangeText={setTitle} maxLength={TITLE_MAX} placeholder="Diwali offer" hint={`${title.length} of ${TITLE_MAX}`} />
          <Field label="Message" value={body} onChangeText={setBody} maxLength={BODY_MAX} multiline placeholder="Write a short message" hint={`${body.length} of ${BODY_MAX}. Keep the main point in the first line.`} />
          {error ? <ErrorNotice text={error} /> : null}
          {done ? <Notice tone="success" icon="checkmark-circle" text={done} /> : null}
          <Button title={busy ? "Sending…" : "Send"} icon="send" onPress={confirm} disabled={!ready || busy} />
        </Card>
        {info?.sent.length ? <SectionHeader title="Sent" /> : null}
        {info?.sent.map((n) => (
          <Card key={n.id}>
            <Text style={[type.heading, { color: t.text }]}>{n.title}</Text>
            <Text style={[type.body, { color: t.muted, marginTop: 2 }]} numberOfLines={2}>{n.body}</Text>
            <Text style={[type.caption, { color: t.muted, marginVertical: space.sm }]}>
              {n.business_name ?? "Everyone"}, {new Date(n.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</Text>
            <Badge label={n.failed ? `${n.sent} sent, ${n.failed} failed` : `Sent to ${phones(n.sent)}`} tone={n.failed ? "attention" : "success"} />
            {n.failed && n.error ? <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>Reason: {REASON[n.error] ?? n.error}</Text> : null}
          </Card>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
