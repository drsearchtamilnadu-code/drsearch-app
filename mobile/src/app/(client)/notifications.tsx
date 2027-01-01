import { useCallback, useState } from "react";
import { FlatList, RefreshControl, Text } from "react-native";
import { useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { space, type, useTheme } from "../../lib/theme";
import { Card, Empty, ErrorNotice } from "../../components/ui";
import { AllowNotificationsCard } from "../../components/AllowNotifications";

/** Messages DR.SEARCH sent to this client. */
export default function Notifications() {
  const t = useTheme();
  const [items, setItems] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setItems(await api<any[]>("/notifications")); }
    catch (e: any) { setError(e.message ?? "Could not load your notifications."); }
    finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return (
    <FlatList style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md }}
      data={items ?? []} keyExtractor={(n) => n.id}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[t.primary]} />}
      ListHeaderComponent={<>{error ? <ErrorNotice text={error} /> : null}<AllowNotificationsCard /></>}
      ListEmptyComponent={items && !error ? <Empty icon="notifications-outline" title="No notifications yet" hint="Messages from DR.SEARCH AI will appear here." /> : undefined}
      renderItem={({ item: n }) => (
        <Card>
          <Text style={[type.heading, { color: t.text }]}>{n.title}</Text>
          <Text style={[type.body, { color: t.text, marginTop: space.xs }]}>{n.body}</Text>
          <Text style={[type.caption, { color: t.muted, marginTop: space.sm }]}>{new Date(n.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</Text>
        </Card>
      )} />
  );
}
