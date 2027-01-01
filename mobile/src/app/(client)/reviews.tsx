import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../lib/auth";
import { SpringPressable } from "../../lib/motion";
import { radius, shadow, space, type, useTheme } from "../../lib/theme";
import { ReviewList } from "../../components/ReviewList";

export default function ClientReviews() {
  const { user } = useAuth();
  const t = useTheme();
  const { show, at } = useLocalSearchParams<{ show?: string; at?: string }>();
  return (
    <View style={{ flex: 1 }}>
      <ReviewList clientId={user!.clientId!} canReply={false} bottomSpace={88} show={show} showKey={at} />
      {/* The wrapper holds the position: SpringPressable styles its inner view, so the touch area would stay behind. */}
      <View style={{ position: "absolute", right: space.lg, bottom: space.lg }}>
        <SpringPressable onPress={() => router.push("/get-reviews")} accessibilityRole="button" accessibilityLabel="Get reviews: QR poster and review link" scaleTo={0.96}
          style={[shadow, { flexDirection: "row", gap: space.sm, minHeight: 56, paddingHorizontal: 20, borderRadius: radius.lg, backgroundColor: t.primary, alignItems: "center", justifyContent: "center" }]}>
          <Ionicons name="qr-code" size={22} color={t.onPrimary} />
          <Text style={[type.heading, { color: t.onPrimary }]}>Get reviews</Text>
        </SpringPressable>
      </View>
    </View>
  );
}
