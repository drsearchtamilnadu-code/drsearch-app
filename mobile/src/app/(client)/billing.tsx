import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Badge, Card } from "../../components/ui";
import { WhatsAppCard } from "../../components/WhatsApp";
import { planBadge } from "../../lib/plan";

/**
 * Shows the client's current DR.SEARCH service plan.
 * Plans are agreed directly with DR.SEARCH (a business service), so the app shows no prices
 * and takes no payments. If in-app purchases are ever added, they must use Google Play Billing.
 */
export default function Billing() {
  const t = useTheme();
  const { user } = useAuth();
  const [plans, setPlans] = useState<any[]>([]);
  const [info, setInfo] = useState<any>(null);
  useFocusEffect(useCallback(() => {
    api<any[]>("/plans").then(setPlans).catch(() => {});
    api(`/clients/${user!.clientId}/subscription`).then(setInfo).catch(() => {});
  }, [user]));
  const sub = info?.subscription;
  const plan = sub ? plans.find((p) => p.code === sub.plan_code || p.name === sub.plan_name) : null;

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }}>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={[type.heading, { color: t.text }]}>Your plan</Text>
          <Badge {...planBadge(sub)} />
        </View>
        <Text style={[type.title, { color: t.text, marginTop: space.sm }]}>{sub ? sub.plan_name : "No plan yet"}</Text>
        {sub?.current_period_end ? (
          <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{sub.status === "active" && !sub.cancel_at_period_end ? "Renews" : sub.status === "active" || new Date(sub.current_period_end) > new Date() ? "Ends" : "Ended"} {new Date(sub.current_period_end).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</Text>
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
      <WhatsAppCard title="Questions about your plan?" subtitle="Chat with DR.SEARCH AI on WhatsApp" message="Hi DR.SEARCH AI, I have a question about my plan." />
    </ScrollView>
  );
}
