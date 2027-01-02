import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import * as Linking from "expo-linking";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { rupees } from "../../lib/price";
import { Badge, Button, Card, ErrorNotice } from "../../components/ui";
import { WhatsAppCard } from "../../components/WhatsApp";
import { businessTitle, useBusinesses } from "../../lib/business";
import { planBadge } from "../../lib/plan";

const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Shows the client's plan, what is taken next and when, and lets them cancel an autopay made with Razorpay. */
export default function Billing() {
  const t = useTheme();
  const { user } = useAuth();
  const { current, list } = useBusinesses();
  const [plans, setPlans] = useState<any[]>([]);
  const [info, setInfo] = useState<any>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(() => api(`/clients/${user!.clientId}/subscription`).then(setInfo).catch(() => {}), [user]);
  useFocusEffect(useCallback(() => {
    api<any[]>("/plans").then(setPlans).catch(() => {});
    load();
  }, [load]));
  async function cancel() {
    setBusy(true); setError("");
    try { await api("/pay/cancel", { method: "POST", body: {} }); setAsking(false); await load(); }
    catch (e: any) { setError(e?.message ?? "Couldn't cancel. Please try again."); }
    finally { setBusy(false); }
  }
  const sub = info?.subscription;
  const plan = sub ? plans.find((p) => p.code === sub.plan_code || p.name === sub.plan_name) : null;

  const renews = sub?.status === "active" && !sub.cancel_at_period_end;
  const canCancel = sub?.provider === "razorpay" && (renews || sub.status === "past_due");

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }}>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={[type.heading, { color: t.text }]}>Your plan</Text>
          <Badge {...planBadge(sub)} />
        </View>
        <Text style={[type.title, { color: t.text, marginTop: space.sm }]}>{sub ? sub.plan_name : "No plan yet"}</Text>
        {current ? <Text style={[type.label, { color: t.text, marginTop: 2 }]}>For {businessTitle(current)}{list.length > 1 ? ". Each business has its own plan." : ""}</Text> : null}
        {sub?.current_period_end ? (
          <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{sub.status === "active" && !sub.cancel_at_period_end ? "Renews" : sub.status === "active" || new Date(sub.current_period_end) > new Date() ? "Ends" : "Ended"} {new Date(sub.current_period_end).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</Text>
        ) : null}
        {renews && sub.amount_inr ? (
          <Text style={[type.body, { color: t.text, marginTop: 2 }]}>
            {sub.intro_amount_inr && new Date(sub.starts_at) > new Date()
              ? `${sub.intro_days ? `${sub.intro_days}-day trial` : "First month"} ${rupees(sub.intro_amount_inr)}. From ${day(sub.starts_at)}, ${rupees(sub.amount_inr)} a month is taken automatically.`
              : `${rupees(sub.amount_inr)} a month, taken automatically.`}
          </Text>
        ) : null}
        {plan?.features?.length ? (
          <View style={{ marginTop: space.md, gap: 6 }}>
            {plan.features.map((f: string) => (
              <View key={f} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <Ionicons name="checkmark-circle" size={18} color={t.success} />
                <Text style={[type.body, { color: t.text, flex: 1 }]}>{f}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>
      {error ? <ErrorNotice text={error} /> : null}
      {sub?.provider === "google_play" ? <Button title="Manage or cancel on Google Play" icon="logo-google-playstore" variant="secondary"
        onPress={() => Linking.openURL("https://play.google.com/store/account/subscriptions?sku=drsearch_plan_999&package=in.drsearch.app")} /> : null}
      {canCancel && !asking ? <Button title="Cancel plan" variant="secondary" onPress={() => setAsking(true)} /> : null}
      {canCancel && asking ? (
        <Card>
          <Text style={[type.heading, { color: t.text }]}>Cancel your plan?</Text>
          <Text style={[type.body, { color: t.muted, marginTop: space.sm, marginBottom: space.md }]}>
            {renews ? `No more payments will be taken. You can use DR.SEARCH AI until ${day(sub.current_period_end)}.` : "Your plan and its automatic payments will stop now."}
          </Text>
          <View style={{ gap: space.sm }}>
            <Button title="Keep my plan" onPress={() => setAsking(false)} disabled={busy} />
            <Button title={busy ? "Cancelling…" : "Yes, cancel my plan"} variant="secondary" onPress={cancel} disabled={busy} />
          </View>
        </Card>
      ) : null}
      <WhatsAppCard title="Questions about your plan?" subtitle="Chat with DR.SEARCH AI on WhatsApp" message="Hi DR.SEARCH AI, I have a question about my plan." />
    </ScrollView>
  );
}
