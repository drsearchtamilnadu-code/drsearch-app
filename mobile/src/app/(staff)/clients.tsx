import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "../../lib/api";
import { radius, space, type, useTheme } from "../../lib/theme";
import { Avatar, Badge, Empty, ErrorNotice } from "../../components/ui";

export default function Clients() {
  const t = useTheme();
  const [items, setItems] = useState<any[]>([]);
  const [find, setFind] = useState("");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true); setError("");
    try { setItems(await api<any[]>("/clients")); } catch (e: any) { setError(e.message); } finally { setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const q = find.trim().toLowerCase();
  const shown = q ? items.filter((c) => [c.business_name, c.business_category, c.city].some((v) => v?.toLowerCase().includes(q))) : items;
  return (
    <FlatList style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, paddingBottom: space.xxl }} data={shown} keyExtractor={(c) => c.id} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}
      ListHeaderComponent={<View style={{ marginBottom: space.md }}>
        {error ? <ErrorNotice text={error} /> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, borderRadius: radius.md, borderWidth: 1.5, borderColor: t.borderStrong, backgroundColor: t.card, paddingHorizontal: space.lg }}>
          <Ionicons name="search" size={19} color={t.muted} />
          <TextInput value={find} onChangeText={setFind} placeholder="Find by name, city or type" placeholderTextColor={t.muted} accessibilityLabel="Find a client" autoCorrect={false}
            style={[type.body, { flex: 1, minWidth: 0, minHeight: 50, color: t.text, outlineStyle: "none" } as any]} />
          {find ? <Pressable onPress={() => setFind("")} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={12}><Ionicons name="close-circle" size={20} color={t.muted} /></Pressable> : null}
        </View>
      </View>}
      ListEmptyComponent={refreshing || error ? undefined : q
        ? <Empty icon="search-outline" title="No match" hint={`No client matches "${find.trim()}".`} />
        : <Empty icon="business-outline" title="No clients yet" hint="Clients assigned to you will appear here." />}
      renderItem={({ item: c, index }) => (
        <Pressable onPress={() => router.push({ pathname: "/client/[id]", params: { id: c.id } })} accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 76, paddingHorizontal: space.lg, paddingVertical: space.md, backgroundColor: pressed ? t.subtle : t.card,
            borderColor: t.border, borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderTopWidth: index ? 0 : 1,
            borderTopLeftRadius: index ? 0 : radius.lg, borderTopRightRadius: index ? 0 : radius.lg,
            borderBottomLeftRadius: index === shown.length - 1 ? radius.lg : 0, borderBottomRightRadius: index === shown.length - 1 ? radius.lg : 0 })}>
          <Avatar name={c.business_name} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[type.heading, { color: t.text }]} numberOfLines={1}>{c.business_name}</Text>
            <Text style={[type.caption, { color: t.muted }]} numberOfLines={1}>{[c.business_category, c.city].filter(Boolean).join(", ")}</Text>
            {c.status === "active" ? null : <View style={{ marginTop: space.xs }}><Badge label="Suspended" tone="attention" /></View>}
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.muted} />
        </Pressable>
      )} />
  );
}
