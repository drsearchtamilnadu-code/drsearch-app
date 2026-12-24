import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "../../lib/api";
import { space, type, useTheme } from "../../lib/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Avatar, Badge, Card, Empty } from "../../components/ui";
import { FadeIn, stagger } from "../../lib/motion";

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
    <FlatList style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }} data={items} keyExtractor={(c) => c.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}
      ListEmptyComponent={refreshing ? undefined : <Empty icon="business-outline" title="No clients" hint="Clients assigned to you will appear here." />}
      renderItem={({ item: c, index }) => (
        <FadeIn delay={stagger(index)}>
        <Card onPress={() => router.push({ pathname: "/client/[id]", params: { id: c.id } })} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Avatar name={c.business_name} size={46} />
          <View style={{ flex: 1 }}>
            <Text style={[type.heading, { color: t.text }]} numberOfLines={1}>{c.business_name}</Text>
            <Text style={[type.caption, { color: t.muted, marginTop: 2 }]} numberOfLines={1}>{[c.business_category, c.city].filter(Boolean).join(" · ")}</Text>
            <View style={{ marginTop: space.sm }}><Badge label={c.status === "active" ? "Active" : "Suspended"} tone={c.status === "active" ? "success" : "attention"} /></View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.muted} />
        </Card>
        </FadeIn>
      )} />
  );
}
