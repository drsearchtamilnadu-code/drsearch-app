/**
 * Small animation kit built on React Native's Animated API (works on Android and web, no extra native code).
 * Keep motion short and calm: 250 to 450 ms, springs for touch, and respect "reduce motion" on the phone.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

export const native = Platform.OS !== "web";
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { reduceMotion = v; }).catch(() => {});
export const motionOff = () => reduceMotion;

/** Fades and slides children in when they first appear. `delay` lets lists stagger. */
export function FadeIn({ children, delay = 0, from = "up", distance = 16, style }: {
  children: ReactNode; delay?: number; from?: "up" | "down" | "scale" | "left"; distance?: number; style?: StyleProp<ViewStyle>;
}) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [v, delay]);
  const shift = v.interpolate({ inputRange: [0, 1], outputRange: [from === "down" ? -distance : distance, 0] });
  const transform = from === "scale" ? [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }]
    : from === "left" ? [{ translateX: shift }] : [{ translateY: shift }];
  return <Animated.View style={[style, { opacity: v, transform }]}>{children}</Animated.View>;
}

/** Delay for the n-th item of a list, capped so long lists don't wait. */
export const stagger = (i: number, step = 60, start = 0) => start + Math.min(i, 8) * step;

/** Pressable that springs down slightly while pressed. */
export function SpringPressable({ children, style, scaleTo = 0.96, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number; children: ReactNode }) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(s, { toValue: v, useNativeDriver: native, speed: 40, bounciness: v === 1 ? 10 : 0 }).start();
  return (
    <Pressable {...rest} onPressIn={(e) => { to(scaleTo); rest.onPressIn?.(e); }} onPressOut={(e) => { to(1); rest.onPressOut?.(e); }}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Counts a number up from 0 (or its last value). Non-numbers are shown as they are. */
export function useCountUp(value: string | number | null | undefined, duration = 900) {
  const target = typeof value === "number" ? value : typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : null;
  const decimals = typeof value === "string" && value.includes(".") ? value.split(".")[1].length : 0;
  const [shown, setShown] = useState(target ?? 0);
  const last = useRef(0);
  useEffect(() => {
    if (target === null) return;
    if (reduceMotion) { setShown(target); last.current = target; return; }
    const from = last.current, start = Date.now();
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(from + (target - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick); else last.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  if (target === null) return value ?? "–";
  return decimals ? shown.toFixed(decimals) : Math.round(shown).toLocaleString("en-IN");
}

/** A value that loops 0 -> 1 -> 0 forever (for floating, pulsing, shimmering). */
export function useLoop(duration = 3000, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const a = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(v, { toValue: 1, duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    a.start();
    return () => a.stop();
  }, [v, duration, delay]);
  return v;
}

/** Tab bar icon that pops when its tab becomes active. */
export function PopIcon({ focused, children }: { focused: boolean; children: ReactNode }) {
  const s = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!focused || reduceMotion) return;
    s.setValue(0.7);
    Animated.spring(s, { toValue: 1, useNativeDriver: native, speed: 14, bounciness: 14 }).start();
  }, [focused, s]);
  return <Animated.View style={{ transform: [{ scale: s }] }}>{children}</Animated.View>;
}
