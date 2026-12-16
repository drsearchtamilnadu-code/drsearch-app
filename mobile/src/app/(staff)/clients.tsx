import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "../../lib/api";
import { space, type, useTheme } from "../../lib/theme";
import { Badge, Card, Empty } from "../../components/ui";

export default function Clients() {
  const t = useTheme();
  const [items, setItems] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true);
    try { setItems(await api<any[]>("/clients")); } finally { setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <FlatList style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, gap: space.md }} data={items} keyExtractor={(c) => c.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}
      ListEmptyComponent={refreshing ? undefined : <Empty title="No clients" hint="Clients assigned to you will appear here." />}
      renderItem={({ item: c }) => (
        <Pressable onPress={() => router.push({ pathname: "/client/[id]", params: { id: c.id } })}>
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={[type.heading, { color: t.text, flex: 1 }]}>{c.business_name}</Text>
              <Badge label={c.status === "active" ? "Active" : "Suspended"} tone={c.status === "active" ? "success" : "attention"} />
            </View>
            <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>{[c.business_category, c.city].filter(Boolean).join(" · ")}</Text>
          </Card>
        </Pressable>
      )} />
  );
}
