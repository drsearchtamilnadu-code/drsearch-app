import { ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Badge, Button, Card, MenuRow } from "../../components/ui";

export default function Profile() {
  const t = useTheme();
  const { user, signOut } = useAuth();
  const ic = (n: keyof typeof Ionicons.glyphMap) => <Ionicons name={n} size={22} color={t.royal} />;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, gap: space.sm }}>
      <Card style={{ marginBottom: space.md }}>
        <Text style={[type.title, { color: t.text }]}>{user?.fullName}</Text>
        <Text style={[type.body, { color: t.muted, marginTop: space.xs }]}>{user?.email}</Text>
        <View style={{ marginTop: space.sm }}><Badge label="Client" tone="success" /></View>
      </Card>
      <Text style={[type.heading, { color: t.text, marginTop: space.sm }]}>Business</Text>
      <MenuRow icon={ic("storefront-outline")} label="Business information" onPress={() => router.push("/business")} />
      <MenuRow icon={ic("logo-google")} label="Google connection" onPress={() => router.push("/google")} />
      <MenuRow icon={ic("flash-outline")} label="Reply automation" onPress={() => router.push("/automation")} />
      <MenuRow icon={ic("card-outline")} label="Subscription & invoices" onPress={() => router.push("/billing")} />
      <MenuRow icon={ic("document-text-outline")} label="Reports" badge="Coming soon" />
      <MenuRow icon={ic("notifications-outline")} label="Notifications" badge="Coming soon" />
      <Text style={[type.heading, { color: t.text, marginTop: space.lg }]}>App</Text>
      <Button title="Sign out" variant="secondary" onPress={async () => { await signOut(); router.replace("/login"); }} />
    </ScrollView>
  );
}
