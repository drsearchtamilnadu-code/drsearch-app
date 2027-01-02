import { useCallback, useState } from "react";
import { Linking, RefreshControl, ScrollView, Switch, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useBusinesses } from "../../lib/business";
import { connectAndChooseBusiness } from "../../lib/google";
import { rupees, usePlanPrice } from "../../lib/price";
import { radius, space, type, useTheme } from "../../lib/theme";
import { Badge, Button, Card, Empty, ErrorNotice, MockBanner } from "../../components/ui";
import { Sheet } from "../../components/BusinessBar";

type State = "selected" | "covered" | "free" | "other" | "needs_plan";
interface Loc { name: string; title: string; category?: string; address?: string; selected: boolean; state: State; businessId: string | null }
interface Group { accountId: string; accountName: string; isMock: boolean; hidden?: number; locations: Loc[] }

/** Choose the Google profile for this plan. Any further profile is added as a business with its own plan. */
export default function PickLocations() {
  const t = useTheme();
  const { user, refresh } = useAuth();
  const { reload, switchTo } = useBusinesses();
  const price = usePlanPrice(true);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ group: Group; loc: Loc } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setGroups(await api<Group[]>("/google/available-locations")); setLoaded(true); setError(null); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load])); // the screen stays alive in the tabs, so read again on each visit

  const all = groups.flatMap((g) => g.locations);
  const chosen = all.filter((l) => l.state === "selected").map((l) => l.name);
  // Only clients from before the one-profile rule can have more than one on a plan. They switch each on or off.
  const several = all.filter((l) => l.state === "selected" || l.state === "covered").length > 1;
  // The server leaves out profiles Google has not verified and only counts them.
  const noneVerified = all.length === 0 && groups.some((g) => g.hidden);
  const first = !all.some((l) => l.state === "selected" || l.state === "covered" || l.state === "needs_plan");

  async function run(work: () => Promise<void>) {
    setSaving(true); setError(null); setAsking(null);
    try { await work(); } catch (e: any) { setError(e.message); } finally { setSaving(false); }
  }
  const select = (names: string[], leave: boolean) => run(async () => {
    await api("/google/locations", { method: "PUT", body: { selected: names } });
    const locs = await api<any[]>(`/clients/${user!.clientId}/locations`);
    for (const l of locs.filter((x) => x.is_managed)) await api(`/locations/${l.id}/sync-reviews`, { method: "POST" }).catch(() => {});
    await reload();
    if (leave) router.replace("/home"); else await load();
  });
  const add = (group: Group, l: Loc) => run(async () => {
    await api("/businesses", { method: "POST", body: { accountId: group.accountId, locationName: l.name } });
    await refresh(); // the new business is open now and has no plan, so the plan screen comes next
    router.replace("/onboarding/plan");
  });
  const openOther = (id: string) => run(async () => { await switchTo(id); router.replace("/home"); });

  const action = (group: Group, l: Loc) => {
    if (l.state === "selected" && !several) return <Badge label="Connected" tone="success" center />;
    if (several && (l.state === "selected" || l.state === "covered"))
      return <Switch value={l.state === "selected"} disabled={saving} onValueChange={(on) => select(on ? [...chosen, l.name] : chosen.filter((n) => n !== l.name), false)}
        trackColor={{ true: t.primary, false: t.border }} thumbColor={t.white} accessibilityLabel={`Manage ${l.title}`} />;
    if (l.state === "other") return <Button compact title="Open" variant="secondary" disabled={saving} onPress={() => openOther(l.businessId!)} />;
    return <Button compact title={l.state === "needs_plan" ? "Add" : "Choose"} variant="secondary" disabled={saving} onPress={() => setAsking({ group, loc: l })} />;
  };
  const extra = asking?.loc.state === "needs_plan";

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }}
      refreshControl={<RefreshControl refreshing={loading || saving} onRefresh={load} colors={[t.primary]} />}>
      {groups.some((g) => g.isMock) ? <MockBanner /> : null}
      {error ? <ErrorNotice text={error} /> : null}
      <Text style={[type.body, { color: t.muted }]}>{first ? "Choose the business for your plan. One plan covers one Google Business Profile."
        : "One plan covers one Google Business Profile. Add another business to start a plan for it."}</Text>
      {loaded && groups.length === 0 ? <Empty title="No connected Google accounts" hint="Connect the Google account that manages your business." /> : null}
      {noneVerified ? (
        <View style={{ gap: space.md }}>
          <Empty icon="shield-checkmark-outline" title="No verified business found"
            hint="Google has not verified your business yet, or has paused it. Finish the verification on Google, then pull down here to refresh. Your plan stays active." />
          <Button title="Open Google Business Profile" icon="open-outline" onPress={() => Linking.openURL("https://business.google.com/locations")} />
        </View>
      ) : groups.map((g) => (
        <Card key={g.accountId}>
          <Text style={[type.label, { color: t.muted, marginBottom: space.sm }]}>{g.accountName}</Text>
          {g.locations.length === 0 ? <Text style={[type.body, { color: t.muted }]}>{g.hidden ? "This Google account has no verified business." : "This Google account has no business locations."}</Text> : null}
          {g.locations.map((l, i) => (
            <View key={l.name} style={{ flexDirection: "row", alignItems: "center", paddingVertical: space.md, gap: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: t.border }}>
              <View style={{ flex: 1 }}>
                <Text style={[type.heading, { color: t.text }]}>{l.title}</Text>
                {l.address || l.category ? <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>{[l.category, l.address].filter(Boolean).join(", ")}</Text> : null}
              </View>
              {action(g, l)}
            </View>
          ))}
        </Card>
      ))}
      {loaded ? <Button title={groups.length ? "Use another Google account" : "Connect Google"} icon="logo-google" variant={groups.length ? "secondary" : "primary"} disabled={saving}
        onPress={async () => { await connectAndChooseBusiness(); await load(); }} /> : null}

      <Sheet open={!!asking} onClose={() => setAsking(null)} title={extra ? "Add this business?" : "Connect this business?"}>
        {asking ? (
          <View style={{ padding: space.lg, borderRadius: radius.lg, backgroundColor: t.subtle }}>
            <Text style={[type.heading, { color: t.text }]}>{asking.loc.title}</Text>
            <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{[asking.loc.category, asking.loc.address].filter(Boolean).join(", ")}</Text>
          </View>
        ) : null}
        <Text style={[type.body, { color: t.muted }]}>{extra
          ? `Your current plan is for another business, so this one needs its own plan${price ? `: ${rupees(price.monthly)} a month` : ""}. You choose the plan on the next screen.`
          : "Your plan will be for this business. You can't move the plan to another business later."}</Text>
        <Button title={extra ? "Continue to plan" : "Connect"} onPress={() => (extra ? add(asking!.group, asking!.loc) : select([asking!.loc.name], true))} />
        <Button title="Choose another" variant="ghost" onPress={() => setAsking(null)} />
      </Sheet>
    </ScrollView>
  );
}
