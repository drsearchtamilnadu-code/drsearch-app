import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Button, Card, Empty, ErrorNotice, MockBanner } from "../../components/ui";

interface Group { accountId: string; accountName: string; isMock: boolean; locations: { name: string; title: string; category?: string; address?: string; selected: boolean }[] }

export default function PickLocations() {
  const t = useTheme();
  const { user } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const g = await api<Group[]>("/google/available-locations");
      setGroups(g);
      setSelected(new Set(g.flatMap((x) => x.locations.filter((l) => l.selected).map((l) => l.name))));
      setError(null);
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  function toggle(name: string, on: boolean) {
    const next = new Set(selected);
    on ? next.add(name) : next.delete(name);
    setSelected(next);
  }

  async function save() {
    setSaving(true);
    try {
      await api("/google/locations", { method: "PUT", body: { selected: [...selected] } });
      const locs = await api<any[]>(`/clients/${user!.clientId}/locations`);
      for (const l of locs.filter((x) => x.is_managed)) await api(`/locations/${l.id}/sync-reviews`, { method: "POST" }).catch(() => {});
      router.replace("/home");
    } catch (e: any) { Alert.alert("Could not save", e.message); } finally { setSaving(false); }
  }

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[t.primary]} />}>
      {groups.some((g) => g.isMock) ? <MockBanner /> : null}
      {error ? <ErrorNotice text={error} /> : null}
      <Text style={[type.title, { color: t.text }]}>Choose locations to manage</Text>
      <Text style={[type.body, { color: t.muted }]}>DR.SEARCH will only read reviews and post for the locations you turn on.</Text>
      {!loading && groups.length === 0 && !error ? <Empty title="No connected Google accounts" hint="Connect Google from the Home tab first." /> : null}
      {groups.map((g) => (
        <Card key={g.accountId}>
          <Text style={[type.label, { color: t.muted, marginBottom: space.sm }]}>{g.accountName}</Text>
          {g.locations.length === 0 ? <Text style={[type.body, { color: t.muted }]}>This Google account has no business locations.</Text> : null}
          {g.locations.map((l, i) => (
            <View key={l.name} style={{ flexDirection: "row", alignItems: "center", paddingVertical: space.md,
              borderTopWidth: i ? 1 : 0, borderTopColor: t.border }}>
              <View style={{ flex: 1, paddingRight: space.md }}>
                <Text style={[type.heading, { color: t.text }]}>{l.title}</Text>
                {l.address || l.category ? <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>{[l.category, l.address].filter(Boolean).join(" · ")}</Text> : null}
              </View>
              <Switch value={selected.has(l.name)} onValueChange={(on) => toggle(l.name, on)}
                trackColor={{ true: t.primary, false: t.border }} thumbColor={t.white} accessibilityLabel={`Manage ${l.title}`} />
            </View>
          ))}
        </Card>
      ))}
      {groups.length ? <Button title={saving ? "Saving…" : `Save ${selected.size} location${selected.size === 1 ? "" : "s"}`} onPress={save} disabled={saving} /> : null}
    </ScrollView>
  );
}
