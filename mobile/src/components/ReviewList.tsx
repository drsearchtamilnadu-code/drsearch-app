import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, RefreshControl, Text, View } from "react-native";
import { api, type Review } from "../lib/api";
import { space, type, useTheme } from "../lib/theme";
import { Badge, Button, Card, Chips, Empty, ErrorNotice, MockBanner, Stars } from "./ui";

const FILTERS = [["all", "All"], ["pending", "Pending"], ["negative", "Negative"], ["replied", "Replied"]] as const;

const STATUS: Record<string, { label: string; tone: "primary" | "attention" | "rating" | "success" }> = {
  pending: { label: "New", tone: "primary" },
  draft: { label: "Draft", tone: "primary" },
  awaiting_approval: { label: "Needs approval", tone: "attention" },
  published: { label: "Replied", tone: "success" },
  failed: { label: "Failed", tone: "attention" },
  skipped: { label: "Skipped", tone: "rating" },
};

/** Shared by client (read-only) and staff (draft + approve) screens. */
export function ReviewList({ clientId, canReply }: { clientId: string; canReply: boolean }) {
  const t = useTheme();
  const [items, setItems] = useState<Review[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");

  const load = useCallback(async () => {
    setRefreshing(true);
    try { setItems(await api<Review[]>(`/clients/${clientId}/reviews${filter === "all" ? "" : `?status=${filter}`}`)); setError(null); }
    catch (e: any) { setError(e.message); }
    finally { setRefreshing(false); }
  }, [clientId, filter]);
  useEffect(() => { load(); }, [load]);

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    try { await fn(); await load(); } catch (e: any) { Alert.alert("Could not complete", e.message); } finally { setBusy(null); }
  }

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: space.lg, gap: space.md }}
      data={items}
      keyExtractor={(r) => r.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}
      ListHeaderComponent={<>
        <Text style={[type.caption, { color: t.muted, marginBottom: space.xs }]}>AI review management</Text>
        <View style={{ marginBottom: space.md }}><Chips options={FILTERS} value={filter} onChange={setFilter} /></View>
        {items.some((r) => r.is_mock) ? <MockBanner /> : null}
        {error ? <ErrorNotice text={error} /> : null}
      </>}
      ListEmptyComponent={refreshing ? undefined : <Empty title={filter === "all" ? "No reviews yet" : "Nothing here"} hint={filter === "all" ? "Connect Google and sync a location to see reviews here." : "No reviews match this filter."} />}
      renderItem={({ item: r }) => {
        const st = STATUS[r.reply_status] ?? STATUS.pending;
        return (
          <Card style={r.star_rating <= 2 ? { borderLeftWidth: 4, borderLeftColor: t.orange } : undefined}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={[type.heading, { color: t.text, flex: 1 }]} numberOfLines={1}>{r.reviewer_name ?? "Customer"}</Text>
              <Badge label={st.label} tone={st.tone} />
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: space.sm }}>
              <Stars n={r.star_rating} />
              <Text style={[type.caption, { color: t.muted }]}>{new Date(r.review_time).toLocaleDateString("en-IN")}</Text>
            </View>
            <Text style={[type.caption, { color: t.muted, marginTop: space.xs }]}>{r.location_title}</Text>
            {r.comment ? <Text style={[type.body, { color: t.text, marginTop: space.sm }]}>{r.comment}</Text> : null}
            {r.latest_reply ? (
              <View style={{ marginTop: space.md, padding: space.md, borderRadius: 10, backgroundColor: t.tint(t.primary) }}>
                <Text style={[type.caption, { color: t.muted }]}>
                  Your reply{r.latest_reply.needs_review_reason ? ` · held: ${r.latest_reply.needs_review_reason}` : ""}
                </Text>
                <Text style={[type.body, { color: t.text, marginTop: space.xs }]}>{r.latest_reply.reply_text}</Text>
              </View>
            ) : null}
            {canReply && r.reply_status !== "published" ? (
              <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.md }}>
                <View style={{ flex: 1 }}>
                  <Button title={r.latest_reply ? "Redraft" : "AI reply"} variant="secondary" disabled={busy === r.id}
                    onPress={() => act(r.id, () => api(`/reviews/${r.id}/ai-reply`, { method: "POST" }))} />
                </View>
                {r.latest_reply && r.latest_reply.status === "awaiting_approval" ? (
                  <View style={{ flex: 1 }}>
                    <Button title="Approve" disabled={busy === r.id}
                      onPress={() => act(r.id, () => api(`/replies/${r.latest_reply!.id}/publish`, { method: "POST", body: {} }))} />
                  </View>
                ) : null}
              </View>
            ) : null}
          </Card>
        );
      }}
    />
  );
}
