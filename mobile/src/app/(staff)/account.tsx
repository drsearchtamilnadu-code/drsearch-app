import { ScrollView, Text } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Button, Card } from "../../components/ui";

export default function Account() {
  const t = useTheme();
  const { user, signOut } = useAuth();
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, gap: space.md }}>
      <Card>
        <Text style={[type.title, { color: t.text }]}>{user?.fullName}</Text>
        <Text style={[type.body, { color: t.muted, marginTop: space.xs }]}>{user?.email} · {user?.role === "super_admin" ? "Super admin" : "Employee"}</Text>
      </Card>
      <Button title="Sign out" onPress={async () => { await signOut(); router.replace("/login"); }} />
    </ScrollView>
  );
}
