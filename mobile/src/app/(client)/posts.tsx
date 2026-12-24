import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { TOPIC_LABEL, when } from "../../lib/posts";
import { FadeIn, SpringPressable, stagger, useLoop } from "../../lib/motion";
import { Animated } from "react-native";
import { radius, shadow, space, type, useTheme } from "../../lib/theme";
import { Badge, Card, Chips, Empty, ErrorNotice, Notice } from "../../components/ui";

const FILTERS = [["all", "All"], ["draft", "Drafts"], ["scheduled", "Scheduled"], ["published", "Published"], ["failed", "Failed"]] as const;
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
  const glow = useLoop(2400);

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
          {items.some((p) => p.is_mock) ? <Notice icon="flask-outline" text="Sample data: posts are not sent to Google until API access is approved." /> : null}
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
                <Badge label={TOPIC_LABEL[p.topic_type] ?? "Update"} tone="brand" />
                <Badge label={p.needs_review_reason ? "Check needed" : st.label} tone={p.needs_review_reason ? "attention" : st.tone} />
                {p.source === "ai" ? <Ionicons name="sparkles" size={14} color={t.navActive} accessibilityLabel="Written with AI" /> : null}
                <View style={{ flex: 1 }} />
                <Text style={[type.caption, { color: t.muted }]}>
                  {p.status === "scheduled" ? when(p.scheduled_at) : p.status === "published" ? when(p.published_at) : when(p.created_at)}
                </Text>
              </View>
              {p.event_title ? <Text style={[type.heading, { color: t.text, marginTop: space.sm }]}>{p.event_title}</Text> : null}
              <Text style={[type.body, { color: t.text, marginTop: space.sm }]} numberOfLines={3}>{p.summary}</Text>
              <Text style={[type.caption, { color: t.muted, marginTop: space.sm }]} numberOfLines={1}>{p.location_title}</Text>
              {p.status === "failed" && p.error ? <View style={{ marginTop: space.sm }}><ErrorNotice text={p.error} /></View> : null}
            </Card>
            </FadeIn>
          );
        }} />
      <View style={{ position: "absolute", right: space.lg, bottom: space.lg }}>
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius.pill, backgroundColor: t.primary,
          opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }), transform: [{ scaleX: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }, { scaleY: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }] }} />
        <SpringPressable onPress={() => router.push("/post-editor")} accessibilityRole="button" accessibilityLabel="New post" scaleTo={0.92}
          style={[shadow, { shadowColor: t.primary, shadowOpacity: 0.3, flexDirection: "row", alignItems: "center", gap: space.sm,
            backgroundColor: t.primary, borderRadius: radius.pill, paddingHorizontal: space.xl, paddingVertical: 14 }]}>
          <Ionicons name="sparkles" size={20} color={t.onPrimary} />
          <Text style={{ color: t.onPrimary, fontSize: 17, fontWeight: "700" }}>New post</Text>
        </SpringPressable>
      </View>
    </View>
  );
}
