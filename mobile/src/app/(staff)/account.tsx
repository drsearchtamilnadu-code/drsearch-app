import { ScrollView, Text } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { useTheme } from "../../lib/theme";
import { Button, Card } from "../../components/ui";

export default function Account() {
  const t = useTheme();
  const { user, signOut } = useAuth();
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Card>
        <Text style={{ color: t.text, fontSize: 18, fontWeight: "700" }}>{user?.fullName}</Text>
        <Text style={{ color: t.muted }}>{user?.email} · {user?.role === "super_admin" ? "Super admin" : "Employee"}</Text>
      </Card>
      <Button title="Sign out" onPress={async () => { await signOut(); router.replace("/login"); }} />
    </ScrollView>
  );
}
