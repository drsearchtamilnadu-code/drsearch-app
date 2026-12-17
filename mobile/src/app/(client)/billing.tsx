import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Badge, Button, Card, Chips, Notice } from "../../components/ui";

export default function Billing() {
  const t = useTheme();
  const { user } = useAuth();
  const [plans, setPlans] = useState<any[]>([]);
  const [info, setInfo] = useState<any>(null);
  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const [picked, setPicked] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    api<any[]>("/plans").then(setPlans);
    api(`/clients/${user!.clientId}/subscription`).then(setInfo);
  }, [user]));
  const sub = info?.subscription;
  const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }}>
      {info && !info.paymentsEnabled ? (
        <Notice tone="attention" text="Online payments are not switched on yet. Razorpay (web) and Google Play Billing (in-app) will be added after account approval. No money moves and no plan activates until a payment is verified by our server." />
      ) : null}
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={[type.heading, { color: t.text }]}>Current subscription</Text>
          <Badge label={sub?.status === "active" ? "Active" : "None"} tone={sub?.status === "active" ? "success" : "rating"} />
        </View>
        <Text style={[type.body, { color: t.muted, marginTop: space.xs }]}>{sub ? `${sub.plan_name} · ${sub.billing_cycle}` : "No active subscription."}</Text>
      </Card>
      <Chips options={[["monthly", "Monthly"], ["annual", "Annual (2 months free)"]] as const} value={cycle} onChange={setCycle} />
      {plans.map((p) => (
        <Card key={p.code} style={p.code === "growth" ? { borderColor: t.primary, borderWidth: 2 } : {}}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
            <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
              <Text style={[type.title, { color: t.text }]}>{p.name}</Text>
              {p.code === "growth" ? <Badge label="Popular" tone="attention" /> : null}
            </View>
            <Text style={[type.title, { color: t.text }]}>
              {inr(cycle === "monthly" ? p.monthly_price_inr : p.annual_price_inr)}
              <Text style={[type.caption, { color: t.muted }]}>{cycle === "monthly" ? "/mo" : "/yr"}</Text>
            </Text>
          </View>
          <View style={{ marginVertical: space.md, gap: 6 }}>
            {p.features.map((f: string) => (
              <View key={f} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <Ionicons name="checkmark-circle" size={18} color={t.success} />
                <Text style={[type.body, { color: t.text, flex: 1 }]}>{f}</Text>
              </View>
            ))}
          </View>
          <Button title="Choose plan" variant={p.code === "growth" ? "primary" : "secondary"} onPress={() => setPicked(p.code)} />
          {picked === p.code ? <View style={{ marginTop: space.md }}><Notice tone="rating" text={`Thanks. DR.SEARCH will contact you to activate ${p.name} until online payments are switched on.`} /></View> : null}
        </Card>
      ))}
      <Text style={[type.caption, { color: t.muted }]}>Custom plans with negotiated pricing are set up by your DR.SEARCH admin. Prices include no GST yet.</Text>
      <Text style={[type.heading, { color: t.text, marginTop: space.md }]}>Invoices</Text>
      <Text style={[type.body, { color: t.muted }]}>No invoices yet.</Text>
      <Text style={[type.heading, { color: t.text, marginTop: space.md }]}>Payment history</Text>
      <Text style={[type.body, { color: t.muted, marginBottom: space.xxl }]}>No payments yet.</Text>
    </ScrollView>
  );
}
