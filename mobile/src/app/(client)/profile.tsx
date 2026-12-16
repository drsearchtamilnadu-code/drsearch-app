import { Alert, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useTheme } from "../../lib/theme";
import { Button, Card } from "../../components/ui";

export default function Profile() {
  const t = useTheme();
  const { user, signOut } = useAuth();
  function disconnect() {
    Alert.alert("Disconnect Google?", "DR.SEARCH will stop managing your reviews and posts.", [
      { text: "Cancel", style: "cancel" },
      { text: "Disconnect", style: "destructive", onPress: async () => { await api("/google/disconnect", { method: "POST" }); Alert.alert("Disconnected"); } },
    ]);
  }
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Card>
        <Text style={{ color: t.text, fontSize: 18, fontWeight: "700" }}>{user?.fullName}</Text>
        <Text style={{ color: t.muted }}>{user?.email}</Text>
      </Card>
      <View style={{ gap: 10 }}>
        <Button title="Disconnect Google access" variant="ghost" onPress={disconnect} />
        <Button title="Sign out" onPress={async () => { await signOut(); router.replace("/login"); }} />
      </View>
    </ScrollView>
  );
}
