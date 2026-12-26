import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Avatar, Badge, Button, Card, MenuGroup, MenuRow, SectionHeader } from "../../components/ui";
import { FadeIn } from "../../lib/motion";
import { AccountLegal } from "../../components/AccountLegal";
import { WhatsAppCard } from "../../components/WhatsApp";

export default function Profile() {
  const t = useTheme();
  const { user, signOut } = useAuth();
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: space.xxl }}>
      <FadeIn from="scale"><Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Avatar name={user?.fullName} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={[type.title, { color: t.text, fontSize: 19 }]} numberOfLines={1}>{user?.fullName}</Text>
          <Text style={[type.caption, { color: t.muted, marginTop: 2 }]} numberOfLines={1}>{user?.email}</Text>
        </View>
        <Badge label="Client" tone="success" />
      </Card></FadeIn>
      <FadeIn delay={100} style={{ gap: space.md }}>
      <SectionHeader title="Business" />
      <MenuGroup>
        <MenuRow icon="storefront-outline" label="Business information" onPress={() => router.push("/business")} />
        <MenuRow icon="link-outline" label="Google connection" onPress={() => router.push("/google")} />
        <MenuRow icon="flash-outline" label="Reply automation" onPress={() => router.push("/automation")} />
        <MenuRow icon="card-outline" label="Your plan" onPress={() => router.push("/billing")} last />
      </MenuGroup>
      </FadeIn>
      <FadeIn delay={200} style={{ gap: space.md }}>
      <SectionHeader title="More" />
      <MenuGroup>
        <MenuRow icon="document-text-outline" label="Reports" badge="Soon" />
        <MenuRow icon="notifications-outline" label="Notifications" onPress={() => router.push("/notifications")} last />
      </MenuGroup>
      </FadeIn>
      <FadeIn delay={250} style={{ gap: space.md }}>
        <SectionHeader title="Contact DR.SEARCH" />
        <WhatsAppCard />
      </FadeIn>
      <FadeIn delay={300} style={{ gap: space.md }}><AccountLegal /></FadeIn>
      <View style={{ marginTop: space.md }}>
        <Button title="Sign out" icon="log-out-outline" variant="secondary" onPress={async () => { await signOut(); router.replace("/login"); }} />
      </View>
    </ScrollView>
  );
}
