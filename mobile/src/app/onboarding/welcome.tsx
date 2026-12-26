import { useEffect, useRef } from "react";
import { Animated, Easing, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { native } from "../../lib/motion";
import { FadeIn } from "../../lib/motion";
import { palette, space, type, useTheme } from "../../lib/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../../components/ui";

/** Shown once the plan is confirmed: a short celebration, then the dashboard. */
export default function Welcome() {
  const t = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const pop = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(pop, { toValue: 1, useNativeDriver: native, speed: 8, bounciness: 14 }),
      Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: native })),
    ]).start();
  }, [pop, ring]);
  const dots = [[-110, -90, palette.gold], [120, -60, palette.orange], [-90, 110, palette.success], [100, 120, palette.white], [0, -140, palette.white]] as const;

  return (
    <LinearGradient colors={t.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl, paddingBottom: space.xl + insets.bottom }}>
      <View style={{ width: 160, height: 160, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={{ position: "absolute", width: 160, height: 160, borderRadius: 80, borderWidth: 3, borderColor: "#FFFFFF66",
          opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.4] }) }] }} />
        {dots.map(([x, y, c], i) => (
          <Animated.View key={i} style={{ position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: c, opacity: pop,
            transform: [{ translateX: pop.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) }, { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) }] }} />
        ))}
        <Animated.View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: palette.success, alignItems: "center", justifyContent: "center", transform: [{ scale: pop }] }}>
          <Ionicons name="checkmark" size={64} color="#FFFFFF" />
        </Animated.View>
      </View>
      <FadeIn delay={300}><Text style={[type.display, { color: t.white, fontSize: 30, textAlign: "center", marginTop: space.xl }]}>You're all set{user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}!</Text></FadeIn>
      <FadeIn delay={420}><Text style={[type.body, { color: t.onHeroMuted, textAlign: "center", marginTop: space.sm }]}>Your DR.SEARCH plan is active. Connect your Google Business Profile to see your reviews.</Text></FadeIn>
      <FadeIn delay={560} style={{ alignSelf: "stretch", marginTop: space.xxl }}>
        <Button title="Open my dashboard" icon="arrow-forward" onPress={() => router.replace("/home")} />
      </FadeIn>
    </LinearGradient>
  );
}
