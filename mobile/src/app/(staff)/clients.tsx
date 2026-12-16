import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text } from "react-native";
import { router } from "expo-router";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/theme";
import { Card, Empty } from "../../components/ui";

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
    <FlatList style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 12 }} data={items} keyExtractor={(c) => c.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      ListEmptyComponent={refreshing ? undefined : <Empty title="No clients" hint="Clients assigned to you will appear here." />}
      renderItem={({ item: c }) => (
        <Pressable onPress={() => router.push({ pathname: "/client/[id]", params: { id: c.id } })}>
          <Card>
            <Text style={{ color: t.text, fontWeight: "600" }}>{c.business_name}</Text>
            <Text style={{ color: c.status === "active" ? t.muted : t.danger }}>{[c.business_category, c.city, c.status].filter(Boolean).join(" · ")}</Text>
          </Card>
        </Pressable>
      )} />
  );
}
