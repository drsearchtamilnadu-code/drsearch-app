import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, RefreshControl, Text, View } from "react-native";
import { api, type Review } from "../lib/api";
import { useTheme } from "../lib/theme";
import { Button, Card, Empty, MockBanner, Stars } from "./ui";

/** Shared by client (read-only) and staff (draft + approve) screens. */
export function ReviewList({ clientId, canReply }: { clientId: string; canReply: boolean }) {
  const t = useTheme();
  const [items, setItems] = useState<Review[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try { setItems(await api<Review[]>(`/clients/${clientId}/reviews`)); setError(null); }
    catch (e: any) { setError(e.message); }
    finally { setRefreshing(false); }
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    try { await fn(); await load(); } catch (e: any) { Alert.alert("Could not complete", e.message); } finally { setBusy(null); }
  }

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      data={items}
      keyExtractor={(r) => r.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      ListHeaderComponent={<>
        {items.some((r) => r.is_mock) ? <MockBanner /> : null}
        {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}
      </>}
      ListEmptyComponent={refreshing ? undefined : <Empty title="No reviews yet" hint="Connect Google and sync a location to see reviews here." />}
      renderItem={({ item: r }) => (
        <Card>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: t.text, fontWeight: "600" }}>{r.reviewer_name ?? "Customer"}</Text>
            <Stars n={r.star_rating} />
          </View>
          <Text style={{ color: t.muted, fontSize: 12, marginTop: 2 }}>{r.location_title} · {new Date(r.review_time).toLocaleDateString("en-IN")}</Text>
          {r.comment ? <Text style={{ color: t.text, marginTop: 8 }}>{r.comment}</Text> : null}
          {r.latest_reply ? (
            <View style={{ marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: t.bg }}>
              <Text style={{ color: t.muted, fontSize: 12 }}>
                Reply · {r.latest_reply.status.replace(/_/g, " ")}{r.latest_reply.needs_review_reason ? ` (${r.latest_reply.needs_review_reason})` : ""}
              </Text>
              <Text style={{ color: t.text, marginTop: 4 }}>{r.latest_reply.reply_text}</Text>
            </View>
          ) : null}
          {canReply && r.reply_status !== "published" ? (
            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              <View style={{ flex: 1 }}>
                <Button title={r.latest_reply ? "Redraft with AI" : "Draft AI reply"} variant="ghost" disabled={busy === r.id}
                  onPress={() => act(r.id, () => api(`/reviews/${r.id}/ai-reply`, { method: "POST" }))} />
              </View>
              {r.latest_reply && r.latest_reply.status === "awaiting_approval" ? (
                <View style={{ flex: 1 }}>
                  <Button title="Approve & publish" disabled={busy === r.id}
                    onPress={() => act(r.id, () => api(`/replies/${r.latest_reply!.id}/publish`, { method: "POST", body: {} }))} />
                </View>
              ) : null}
            </View>
          ) : null}
        </Card>
      )}
    />
  );
}
