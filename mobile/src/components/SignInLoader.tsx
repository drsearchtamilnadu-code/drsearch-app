/**
 * Full-screen loading animation for the Google sign-in wait: from the tap on "Continue with Google",
 * through Google's account picker and the server check, until the dashboard opens.
 * Brand colours only (navy, royal, electric, orange, gold, white).
 */
import { useEffect, useState } from "react";
import { Animated, Easing, Image, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { palette, space, type } from "../lib/theme";
import { motionOff, native, useLoop } from "../lib/motion";
import { logo } from "./ui";

export type SignInStage = "google" | "account" | "dashboard";
const STEPS: { key: SignInStage; label: string }[] = [
  { key: "google", label: "Connecting to Google" },
  { key: "account", label: "Securing your account" },
  { key: "dashboard", label: "Opening your dashboard" },
];

/** A value that runs 0 → 1 forever (for spinning and sliding), unlike useLoop which swings back. */
function useSpin(duration: number) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (motionOff()) return;
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: native }));
    a.start();
    return () => a.stop();
  }, [v, duration]);
  return v;
}

function Dots() {
  const a = useLoop(900), b = useLoop(900, 150), c = useLoop(900, 300);
  return (
    <View style={{ flexDirection: "row", gap: 4, marginLeft: 6 }}>
      {[a, b, c].map((v, i) => (
        <Animated.View key={i} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: palette.gold,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }} />
      ))}
    </View>
  );
}

export function SignInLoader({ stage, slow }: { stage: SignInStage; slow: boolean }) {
  const fade = useState(() => new Animated.Value(0))[0];
  const spin = useSpin(1400), spinBack = useSpin(2600), bar = useSpin(1500);
  const pulse = useLoop(1800);
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [fade]);
  const current = STEPS.findIndex((s) => s.key === stage);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const rotateBack = spinBack.interpolate({ inputRange: [0, 1], outputRange: ["360deg", "0deg"] });

  return (
    <Animated.View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: fade, zIndex: 50 }}
      accessibilityRole="progressbar" accessibilityLabel={`Signing in. ${STEPS[current].label}`} accessibilityLiveRegion="polite">
      <LinearGradient colors={[palette.navy, palette.royal]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl }}>
        {/* Logo with a soft pulsing halo and two counter-rotating brand rings */}
        <View style={{ width: 168, height: 168, alignItems: "center", justifyContent: "center" }}>
          <Animated.View style={{ position: "absolute", width: 168, height: 168, borderRadius: 84, backgroundColor: palette.electric,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.10, 0.28] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1.06] }) }] }} />
          <Animated.View style={{ position: "absolute", width: 136, height: 136, borderRadius: 68, borderWidth: 4,
            borderColor: "transparent", borderTopColor: palette.orange, borderRightColor: palette.gold, transform: [{ rotate }] }} />
          <Animated.View style={{ position: "absolute", width: 116, height: 116, borderRadius: 58, borderWidth: 2,
            borderColor: "transparent", borderBottomColor: palette.white + "99", borderLeftColor: palette.electric, transform: [{ rotate: rotateBack }] }} />
          <Animated.View style={{ transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.04] }) }] }}>
            <Image source={logo} style={{ width: 80, height: 80, borderRadius: 22 }} accessibilityIgnoresInvertColors />
          </Animated.View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", marginTop: space.xl }}>
          <Text style={[type.title, { color: palette.white }]}>{STEPS[current].label}</Text>
          <Dots />
        </View>

        {/* Sliding progress bar */}
        <View style={{ width: 220, height: 4, borderRadius: 2, backgroundColor: "#FFFFFF26", marginTop: space.lg, overflow: "hidden" }}>
          <Animated.View style={{ width: 90, height: 4, borderRadius: 2, backgroundColor: palette.orange,
            transform: [{ translateX: bar.interpolate({ inputRange: [0, 1], outputRange: [-90, 220] }) }] }} />
        </View>

        {/* The three steps, ticked off as they finish */}
        <View style={{ marginTop: space.xl, gap: space.md, alignSelf: "center" }}>
          {STEPS.map((s, i) => {
            const done = i < current, active = i === current;
            return (
              <View key={s.key} style={{ flexDirection: "row", alignItems: "center", gap: space.md, opacity: done || active ? 1 : 0.5 }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center",
                  backgroundColor: done ? palette.success : active ? palette.orange : "#FFFFFF26" }}>
                  {done ? <Ionicons name="checkmark" size={15} color={palette.white} />
                    : <Text style={{ fontFamily: type.label.fontFamily, color: palette.white, fontSize: 12, fontWeight: "700" }}>{i + 1}</Text>}
                </View>
                <Text style={[type.body, { color: palette.white, fontWeight: active ? "700" : "500" }]}>{s.label}</Text>
              </View>
            );
          })}
        </View>

        {slow ? (
          <Text style={[type.caption, { color: "#D6E4FB", marginTop: space.xl, textAlign: "center", maxWidth: 300 }]}>
            Starting up the DR.SEARCH AI server. The first sign-in after a quiet spell can take up to a minute.
          </Text>
        ) : null}
      </LinearGradient>
    </Animated.View>
  );
}
