import { Image, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Animated } from "react-native";
import { palette, space, type, useTheme } from "../lib/theme";
import { FadeIn, useLoop } from "../lib/motion";
import { logo } from "./ui";
import { WhatsAppIconButton } from "./WhatsApp";

/** Gradient header for the sign-up steps: logo, WhatsApp, step dots, title. */
export function OnboardingHeader({ step, total = 2, title, subtitle }: { step: number; total?: number; title: string; subtitle: string }) {
  const t = useTheme();
  const a = useLoop(9000);
  return (
    <LinearGradient colors={t.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: 56, paddingBottom: 64, paddingHorizontal: space.xl, overflow: "hidden" }}>
      <Animated.View style={{ position: "absolute", width: 240, height: 240, borderRadius: 120, backgroundColor: "#FFFFFF12", right: -80, top: -90,
        transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Image source={logo} style={{ width: 44, height: 44, borderRadius: 14 }} accessibilityLabel="DR.SEARCH" />
        <WhatsAppIconButton message="Hi DR.SEARCH, I need help signing up." />
      </View>
      <View style={{ flexDirection: "row", gap: 6, marginTop: space.xl }} accessibilityLabel={`Step ${step} of ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ height: 6, borderRadius: 3, width: i + 1 === step ? 28 : 12, backgroundColor: i + 1 <= step ? palette.gold : "#FFFFFF40" }} />
        ))}
      </View>
      <FadeIn delay={80}><Text style={[type.caption, { color: t.onHeroMuted, marginTop: space.md, fontWeight: "700", letterSpacing: 0.6 }]}>STEP {step} OF {total}</Text></FadeIn>
      <FadeIn delay={140}><Text style={[type.display, { color: t.white, fontSize: 28, marginTop: 4 }]}>{title}</Text></FadeIn>
      <FadeIn delay={220}><Text style={[type.body, { color: t.onHeroMuted, marginTop: space.xs }]}>{subtitle}</Text></FadeIn>
    </LinearGradient>
  );
}
