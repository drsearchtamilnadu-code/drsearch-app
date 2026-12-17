import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radius, shadow, space, type, useTheme } from "../../lib/theme";
import { Chips, Empty, Notice } from "../../components/ui";

const FILTERS = [["all", "All"], ["scheduled", "Scheduled"], ["approval", "Pending approval"], ["published", "Published"], ["failed", "Failed"]] as const;

export default function Posts() {
  const t = useTheme();
  const [f, setF] = useState<(typeof FILTERS)[number][0]>("all");
  const [tapped, setTapped] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: 120 }}>
                <Chips options={FILTERS} value={f} onChange={setF} />
        {tapped ? <Notice tone="rating" text="The AI post writer and scheduler (What's New, Event and Offer posts) are the next part of the build." /> : null}
        <Empty icon="megaphone-outline" title="No posts yet" hint="AI-drafted posts, scheduled posts and your publishing history will appear here." />
      </ScrollView>
      <Pressable onPress={() => setTapped(true)} accessibilityRole="button" accessibilityLabel="New post"
        style={[shadow, { shadowColor: t.primary, shadowOpacity: 0.3, position: "absolute", right: space.lg, bottom: space.lg, flexDirection: "row", alignItems: "center", gap: space.sm,
          backgroundColor: t.primary, borderRadius: radius.pill, paddingHorizontal: space.xl, paddingVertical: 14 }]}>
        <Ionicons name="add" size={22} color={t.onPrimary} />
        <Text style={{ color: t.onPrimary, fontSize: 18, fontWeight: "700" }}>New post</Text>
      </Pressable>
    </View>
  );
}
