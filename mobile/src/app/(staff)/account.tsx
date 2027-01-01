import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { space, type, useTheme } from "../../lib/theme";
import { Avatar, Badge, Button } from "../../components/ui";
import { AccountLegal } from "../../components/AccountLegal";

export default function Account() {
  const t = useTheme();
  const { user, signOut } = useAuth();
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.lg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.lg, paddingVertical: space.sm }}>
        <Avatar name={user?.fullName} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={[type.title, { color: t.text, fontSize: 21 }]} numberOfLines={1}>{user?.fullName}</Text>
          <Text style={[type.caption, { color: t.muted }]} numberOfLines={1}>{user?.email}</Text>
        </View>
        <Badge label={user?.role === "super_admin" ? "Admin" : "Team"} tone="brand" center />
      </View>
      <View style={{ gap: space.md }}><AccountLegal /></View>
      <Button title="Sign out" icon="log-out-outline" variant="secondary" onPress={async () => { await signOut(); router.replace("/login"); }} />
    </ScrollView>
  );
}
