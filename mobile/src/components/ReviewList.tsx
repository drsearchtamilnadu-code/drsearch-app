import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, RefreshControl, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, type Review } from "../lib/api";
import { radius, space, type, useTheme } from "../lib/theme";
import { Badge, Button, Card, Chips, Empty, ErrorNotice, MockBanner, Stars } from "./ui";
import { FadeIn, stagger } from "../lib/motion";
import { ReportAi } from "./ReportAi";
import { ago, dateTime } from "../lib/time";

const FILTERS = [["all", "All"], ["pending", "No reply yet"], ["negative", "1 and 2 stars"], ["replied", "Replied"]] as const;

const STATUS: Record<string, { label: string; tone: "primary" | "attention" | "rating" | "success" }> = {
  pending: { label: "New", tone: "primary" },
  draft: { label: "Draft", tone: "primary" },
  awaiting_approval: { label: "Needs approval", tone: "attention" },
  published: { label: "Replied", tone: "success" },
  failed: { label: "Failed", tone: "attention" },
  skipped: { label: "Skipped", tone: "rating" },
};

/** Shared by client (read-only) and staff (draft + approve) screens. */
export function ReviewList({ clientId, canReply, bottomSpace = 0, show, showKey }: { clientId: string; canReply: boolean; /** Room for a floating button. */ bottomSpace?: number; /** Filter to open with. */ show?: string; /** Changes each time `show` is asked for again. */ showKey?: string }) {
  const t = useTheme();
  const [items, setItems] = useState<Review[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  useEffect(() => { const f = FILTERS.find(([k]) => k === show); if (f) setFilter(f[0]); }, [show, showKey]);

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
      contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: space.lg + bottomSpace }}
      data={items}
      keyExtractor={(r) => r.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}
      ListHeaderComponent={<>
        <View style={{ marginBottom: space.sm }}><Chips options={FILTERS} value={filter} onChange={setFilter} /></View>
        {items.some((r) => r.is_mock) ? <MockBanner /> : null}
        {error ? <ErrorNotice text={error} /> : null}
      </>}
      ListEmptyComponent={refreshing ? undefined : <Empty icon="chatbubbles-outline" title={filter === "all" ? "No reviews yet" : "Nothing here"}
        hint={filter === "all" ? "Connect Google and sync a location to see reviews here." : "No reviews match this filter."} />}
      renderItem={({ item: r, index }) => {
        const st = STATUS[r.reply_status] ?? STATUS.pending;
        const negative = r.star_rating <= 2;
        return (
          <FadeIn key={`${r.id}-${filter}`} delay={stagger(index)}>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.sm }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[type.heading, { color: t.text }]} numberOfLines={1}>{r.reviewer_name ?? "Customer"}</Text>
                <View style={{ alignSelf: "flex-start", ...(negative ? { backgroundColor: t.tint(t.orange), borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, marginLeft: -8 } : null) }}><Stars n={r.star_rating} size={18} /></View>
                <Text style={[type.caption, { color: t.muted }]}><Text style={{ color: t.text, fontWeight: "600" }}>{ago(r.review_time)}</Text> · {dateTime(r.review_time)}</Text>
              </View>
              <Badge label={st.label} tone={st.tone} />
            </View>
            {r.comment ? <Text style={[type.body, { color: t.text, fontSize: 17, lineHeight: 26, marginTop: space.md }]}>{r.comment}</Text> : null}
            <Text style={[type.caption, { color: t.muted, marginTop: space.sm }]}>{r.location_title}</Text>
            {r.latest_reply ? (
              <View style={{ marginTop: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: t.subtle }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name={r.latest_reply.status === "published" ? "arrow-undo" : "sparkles"} size={14} color={t.navActive} />
                  <Text style={[type.label, { color: t.navActive }]}>
                    {r.latest_reply.status === "published" ? "Your reply" : "AI draft"}
                  </Text>
                </View>
                {r.latest_reply.needs_review_reason ? (
                  <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>Held for review: {r.latest_reply.needs_review_reason}</Text>
                ) : null}
                <Text style={[type.body, { color: t.text, marginTop: space.xs }]}>{r.latest_reply.reply_text}</Text>
                {r.latest_reply.status === "published" && r.latest_reply.published_at ? <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>Sent {dateTime(r.latest_reply.published_at)}</Text> : null}
                {r.latest_reply.status !== "published" ? <ReportAi kind="review_reply" content={r.latest_reply.reply_text} /> : null}
              </View>
            ) : null}
            {canReply && r.reply_status !== "published" ? (
              <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.md }}>
                <View style={{ flex: 1 }}>
                  <Button compact icon="sparkles" title={r.latest_reply ? "Redraft" : "AI reply"} variant="secondary" disabled={busy === r.id}
                    onPress={() => act(r.id, () => api(`/reviews/${r.id}/ai-reply`, { method: "POST" }))} />
                </View>
                {r.latest_reply && r.latest_reply.status === "awaiting_approval" ? (
                  <View style={{ flex: 1 }}>
                    <Button compact icon="checkmark" title="Approve" disabled={busy === r.id}
                      onPress={() => act(r.id, () => api(`/replies/${r.latest_reply!.id}/publish`, { method: "POST", body: {} }))} />
                  </View>
                ) : null}
              </View>
            ) : null}
          </Card>
          </FadeIn>
        );
      }}
    />
  );
}
