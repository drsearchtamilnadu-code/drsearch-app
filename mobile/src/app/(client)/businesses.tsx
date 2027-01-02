import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { businessTitle, useBusinesses, type Business } from "../../lib/business";
import { space, type, useTheme } from "../../lib/theme";
import { Badge, Button, Card, ErrorNotice, MenuGroup, MenuRow, Notice } from "../../components/ui";
import { BusinessLogo, Sheet } from "../../components/BusinessBar";

/** All of the client's businesses. Each has its own Google profile and its own plan. */
export default function Businesses() {
  const t = useTheme();
  const { list, reload, switchTo } = useBusinesses();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<Business | null>(null);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  const unpaid = list.filter((b) => b.needs_plan).length;

  async function run(work: () => Promise<void>) {
    setBusy(true); setError("");
    try { await work(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  const open = (b: Business) => run(async () => { await switchTo(b.id); router.replace(b.needs_plan ? "/onboarding/plan" : "/home"); });
  const remove = (b: Business) => run(async () => { setRemoving(null); await api(`/businesses/${b.id}`, { method: "DELETE" }); await reload(); });

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }}>
      {unpaid ? <Notice text={`${unpaid} of ${list.length} businesses ${unpaid === 1 ? "has" : "have"} no active plan.`} /> : null}
      {error ? <ErrorNotice text={error} /> : null}
      {list.map((b) => (
        <Card key={b.id} style={b.current ? { borderColor: t.link } : undefined}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <BusinessLogo business={b} size={52} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[type.heading, { color: t.text }]}>{businessTitle(b)}</Text>
              <Text numberOfLines={2} style={[type.caption, { color: t.muted }]}>{b.address ?? b.city ?? "Google not connected"}</Text>
            </View>
            <Badge label={b.needs_plan ? "No plan" : b.current ? "Open now" : "Active"} tone={b.needs_plan ? "rating" : "success"} center />
          </View>
          {!b.current || b.can_remove ? (
            <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.md }}>
              {!b.current ? <View style={{ flex: 1 }}><Button compact title={b.needs_plan ? "Start a plan" : "Open"} disabled={busy} onPress={() => open(b)} /></View> : null}
              {b.can_remove ? <View style={{ flex: 1 }}><Button compact title="Remove" variant="secondary" disabled={busy} onPress={() => setRemoving(b)} /></View> : null}
            </View>
          ) : null}
        </Card>
      ))}
      <MenuGroup><MenuRow icon="add" label="Add a business" note="Connect another Google Business Profile. Each business needs its own plan." onPress={() => router.push("/locations")} last /></MenuGroup>
      <Sheet open={!!removing} onClose={() => setRemoving(null)} title="Remove this business?"
        hint={removing ? `${businessTitle(removing)} and its reviews, posts and keywords will be deleted from DR.SEARCH AI. This can't be undone. Your Google profile is not changed.` : undefined}>
        <Button title="Keep it" onPress={() => setRemoving(null)} />
        <Button title="Yes, remove it" variant="secondary" onPress={() => remove(removing!)} />
      </Sheet>
    </ScrollView>
  );
}
