import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Avatar, Badge, Button, Card } from "../../components/ui";
import { AccountLegal } from "../../components/AccountLegal";

export default function Account() {
  const t = useTheme();
  const { user, signOut } = useAuth();
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.lg }}>
      <Card style={{ alignItems: "center", paddingVertical: space.xl }}>
        <Avatar name={user?.fullName} size={72} />
        <Text style={[type.title, { color: t.text, marginTop: space.md }]}>{user?.fullName}</Text>
        <Text style={[type.caption, { color: t.muted, marginTop: 2 }]}>{user?.email}</Text>
        <View style={{ marginTop: space.md }}><Badge label={user?.role === "super_admin" ? "Super admin" : "Employee"} tone="brand" /></View>
      </Card>
      <View style={{ gap: space.md }}><AccountLegal /></View>
      <Button title="Sign out" icon="log-out-outline" variant="secondary" onPress={async () => { await signOut(); router.replace("/login"); }} />
    </ScrollView>
  );
}
