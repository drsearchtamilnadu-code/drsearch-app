import { View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { SpringPressable } from "../../lib/motion";
import { shadow, space, useTheme } from "../../lib/theme";
import { ReviewList } from "../../components/ReviewList";

export default function ClientReviews() {
  const { user } = useAuth();
  const t = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <ReviewList clientId={user!.clientId!} canReply={false} bottomSpace={88} />
      {/* The wrapper holds the position: SpringPressable styles its inner view, so the touch area would stay behind. */}
      <View style={{ position: "absolute", right: space.lg, bottom: space.lg }}>
        <SpringPressable onPress={() => router.push("/get-reviews")} accessibilityRole="button" accessibilityLabel="Get reviews: QR poster and review link" scaleTo={0.9}
          style={[shadow, { width: 60, height: 60, borderRadius: 30, backgroundColor: t.primary, alignItems: "center", justifyContent: "center", elevation: 6, shadowOpacity: 0.25 }]}>
          <Ionicons name="qr-code-outline" size={28} color={t.onPrimary} />
        </SpringPressable>
      </View>
    </View>
  );
}
