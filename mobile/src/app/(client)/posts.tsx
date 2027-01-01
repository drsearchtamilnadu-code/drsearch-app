import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { TOPIC_LABEL, when } from "../../lib/posts";
import { FadeIn, SpringPressable, stagger } from "../../lib/motion";
import { radius, shadow, space, type, useTheme } from "../../lib/theme";
import { Badge, Card, Chips, Empty, ErrorNotice, Notice, type IconName } from "../../components/ui";

const FILTERS = [["all", "All"], ["draft", "Drafts"], ["scheduled", "Scheduled"], ["published", "Published"], ["failed", "Failed"]] as const;
const TOPIC_ICON: Record<string, IconName> = { STANDARD: "megaphone-outline", OFFER: "pricetag-outline", EVENT: "calendar-outline" };
const STATUS: Record<string, { label: string; tone: "primary" | "attention" | "rating" | "success" | "brand" }> = {
  draft: { label: "Draft", tone: "brand" }, scheduled: { label: "Scheduled", tone: "rating" }, publishing: { label: "Publishing", tone: "primary" },
  published: { label: "Published", tone: "success" }, failed: { label: "Failed", tone: "attention" },
};

export default function Posts() {
  const t = useTheme();
  const { user } = useAuth();
  const [f, setF] = useState<(typeof FILTERS)[number][0]>("all");
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try { setItems(await api<any[]>(`/clients/${user!.clientId}/posts?status=${f}`)); setError(null); }
    catch (e: any) { setError(e.message); } finally { setRefreshing(false); }
  }, [user, f]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <FlatList data={items} keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[t.primary]} />}
        ListHeaderComponent={<View style={{ gap: space.sm }}>
          <Chips options={FILTERS} value={f} onChange={setF} />
          {items.some((p) => p.is_mock) ? <Notice icon="flask-outline" text="Sample data. Posts are not sent to Google yet." /> : null}
          {error ? <ErrorNotice text={error} /> : null}
        </View>}
        ListEmptyComponent={refreshing ? undefined : <Empty icon="megaphone-outline" title={f === "all" ? "No posts yet" : "Nothing here"}
          hint="Tap New post and tell the AI what to say. You can edit, schedule or publish every draft." />}
        renderItem={({ item: p, index }) => {
          const st = STATUS[p.status] ?? STATUS.draft;
          return (
            <FadeIn key={`${p.id}-${f}`} delay={stagger(index)}>
            <Card onPress={() => router.push({ pathname: "/post-editor", params: { id: p.id } })}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <Ionicons name={TOPIC_ICON[p.topic_type] ?? "megaphone-outline"} size={18} color={t.navActive} />
                <Text style={[type.label, { color: t.navActive, flex: 1 }]}>{TOPIC_LABEL[p.topic_type] ?? "Update"}</Text>
                <Badge label={p.needs_review_reason ? "Check needed" : st.label} tone={p.needs_review_reason ? "attention" : st.tone} />
              </View>
              {p.event_title ? <Text style={[type.heading, { color: t.text, marginTop: space.sm }]}>{p.event_title}</Text> : null}
              <Text style={[type.body, { color: t.text, marginTop: space.xs }]} numberOfLines={3}>{p.summary}</Text>
              <Text style={[type.caption, { color: t.muted, marginTop: space.sm }]} numberOfLines={2}>
                {p.status === "scheduled" ? `Goes out ${when(p.scheduled_at)}` : p.status === "published" ? `Published ${when(p.published_at)}` : `Written ${when(p.created_at)}`}, {p.location_title}
              </Text>
              {p.status === "failed" && p.error ? <View style={{ marginTop: space.sm }}><ErrorNotice text={p.error} /></View> : null}
            </Card>
            </FadeIn>
          );
        }} />
      <View style={{ position: "absolute", right: space.lg, bottom: space.lg }}>
        <SpringPressable onPress={() => router.push("/post-editor")} accessibilityRole="button" accessibilityLabel="New post" scaleTo={0.96}
          style={[shadow, { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 56, backgroundColor: t.primary, borderRadius: radius.lg, paddingHorizontal: 20 }]}>
          <Ionicons name="add" size={24} color={t.onPrimary} />
          <Text style={[type.heading, { color: t.onPrimary }]}>New post</Text>
        </SpringPressable>
      </View>
    </View>
  );
}
