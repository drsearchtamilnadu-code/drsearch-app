import { useEffect, useRef } from "react";
import { Animated, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { motionOff, native } from "../../lib/motion";
import { FadeIn } from "../../lib/motion";
import { palette, space, type, useTheme } from "../../lib/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../../components/ui";
import { connectAndChooseBusiness } from "../../lib/google";
import { Pressable } from "react-native";

/** Shown once the plan is confirmed: a short celebration, then the dashboard. */
export default function Welcome() {
  const t = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (motionOff()) { pop.setValue(1); return; }
    Animated.spring(pop, { toValue: 1, useNativeDriver: native, speed: 8, bounciness: 10 }).start();
  }, [pop]);
  const dots = [[-110, -90, palette.gold], [120, -60, palette.orange], [-130, 20, palette.electric], [135, 40, palette.white], [0, -140, palette.white]] as const;

  return (
    <View style={{ flex: 1, backgroundColor: palette.royal, alignItems: "center", justifyContent: "center", padding: space.xl, paddingBottom: space.xl + insets.bottom }}>
      <View style={{ width: 160, height: 160, alignItems: "center", justifyContent: "center" }}>
        {dots.map(([x, y, c], i) => (
          <Animated.View key={i} style={{ position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: c, opacity: pop,
            transform: [{ translateX: pop.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) }, { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) }] }} />
        ))}
        <Animated.View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: palette.success, alignItems: "center", justifyContent: "center", transform: [{ scale: pop }] }}>
          <Ionicons name="checkmark" size={64} color="#FFFFFF" />
        </Animated.View>
      </View>
      <FadeIn delay={300}><Text style={[type.display, { color: t.white, textAlign: "center", marginTop: space.xl }]}>You're all set{user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}!</Text></FadeIn>
      <FadeIn delay={420}><Text style={[type.body, { color: t.onHeroMuted, textAlign: "center", marginTop: space.sm }]}>Your DR.SEARCH AI plan is active. Now connect your business: sign in on Google's page, then choose your business from the list.</Text></FadeIn>
      <FadeIn delay={560} style={{ alignSelf: "stretch", marginTop: space.xxl }}>
        <Button title="Connect your business" icon="storefront-outline" onPress={async () => { router.replace("/home"); await connectAndChooseBusiness(); }} />
        <Pressable onPress={() => router.replace("/home")} accessibilityRole="button" style={{ alignSelf: "center", padding: space.md, marginTop: space.sm }}>
          <Text style={[type.body, { color: t.onHeroMuted }]}>Later, open my dashboard</Text>
        </Pressable>
      </FadeIn>
    </View>
  );
}
