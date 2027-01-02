import { useState, type ReactNode } from "react";
import { Image, Modal, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { businessTitle, useBusinesses, type Business } from "../lib/business";
import { radius, space, type, useTheme } from "../lib/theme";
import { Avatar, Button, ErrorNotice } from "./ui";

/** The profile's Google logo, or its cover photo, or the business's initials when Google has neither. */
export function BusinessLogo({ business, size = 44 }: { business: Business | null; size?: number }) {
  const t = useTheme();
  const [broken, setBroken] = useState<string | null>(null);
  const url = [business?.logo_url, business?.cover_url].find((u) => u && u !== broken);
  if (!url) return <View style={{ borderRadius: size / 2, backgroundColor: t.card }}><Avatar name={business ? businessTitle(business) : null} size={size} /></View>;
  return <Image source={{ uri: url }} onError={() => setBroken(url)} accessibilityIgnoresInvertColors
    style={{ width: size, height: size, borderRadius: size * 0.26, backgroundColor: t.subtle, borderWidth: 1, borderColor: t.border }} />;
}

/** A panel that slides up from the bottom. Tapping outside closes it. */
export function Sheet({ open, onClose, title, hint, children }: { open: boolean; onClose(): void; title: string; hint?: string; children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: "#071A3D99" }} />
        <View style={{ maxHeight: "80%", backgroundColor: t.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.lg + insets.bottom, gap: space.md }}>
          <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: t.borderStrong }} />
          <View>
            <Text accessibilityRole="header" style={[type.title, { color: t.text }]}>{title}</Text>
            {hint ? <Text style={[type.body, { color: t.muted, marginTop: 2 }]}>{hint}</Text> : null}
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

function SwitchSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const t = useTheme();
  const { list, current, switchTo } = useBusinesses();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pick(b: Business) {
    if (b.id === current?.id) return onClose();
    setBusy(true); setError("");
    try { await switchTo(b.id); onClose(); router.replace(b.needs_plan ? "/onboarding/plan" : "/home"); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }
  const go = (to: "/businesses" | "/locations") => { onClose(); router.push(to); };
  return (
    <Sheet open={open} onClose={onClose} title="Switch business" hint="Choose the business you want to manage">
      {error ? <ErrorNotice text={error} /> : null}
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.sm }}>
        {list.map((b) => {
          const on = b.id === current?.id;
          return (
            <Pressable key={b.id} onPress={() => pick(b)} disabled={busy} accessibilityRole="button" accessibilityState={{ selected: on, disabled: busy }}
              style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: on ? t.subtle : t.card, borderWidth: 1, borderColor: on ? t.link : t.border, opacity: busy ? 0.6 : 1 }}>
              <BusinessLogo business={b} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={[type.heading, { color: t.text }]}>{businessTitle(b)}</Text>
                <Text numberOfLines={1} style={[type.caption, { color: t.muted }]}>{b.needs_plan ? "No active plan" : b.address ?? b.city ?? "Google not connected"}</Text>
              </View>
              {on ? <Ionicons name="checkmark" size={22} color={t.link} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      {current && !current.needs_plan ? (<>
        <Button title="Add a business" icon="add" onPress={() => go("/locations")} />
        <Button title="Manage all businesses" variant="ghost" onPress={() => go("/businesses")} />
      </>) : null}
    </Sheet>
  );
}

/** The open business: logo, name and Google connection. Tap it to switch. `dark` is for the blue header on Home. */
export function BusinessBar({ dark, bell = true }: { dark?: boolean; bell?: boolean }) {
  const t = useTheme();
  const { current } = useBusinesses();
  const [open, setOpen] = useState(false);
  const fg = dark ? t.white : t.text, soft = dark ? t.onHeroMuted : t.muted;
  const place = current?.locality ?? current?.city;
  const status = !current ? " " : `${current.needs_plan ? "No active plan" : current.is_mock ? "Sample data" : current.connected ? "Connected to Google" : "Google not connected"}${place ? ` · ${place}` : ""}`;
  const good = !!current?.connected && !current.needs_plan && !current.is_mock;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, flex: 1 }}>
      <Pressable onPress={() => setOpen(true)} disabled={!current} accessibilityRole="button" accessibilityLabel={current ? `${businessTitle(current)}. ${status}. Switch business` : "Loading your business"}
        style={{ flexDirection: "row", alignItems: "center", gap: space.md, flex: 1, minHeight: 48 }}>
        <BusinessLogo business={current} size={46} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text numberOfLines={1} style={[type.heading, { color: fg, fontSize: 18, fontWeight: "700", flexShrink: 1 }]}>{current ? businessTitle(current) : " "}</Text>
            {current ? <Ionicons name="chevron-down" size={16} color={soft} /> : null}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {current ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: good ? t.success : t.gold }} /> : null}
            <Text numberOfLines={1} style={[type.caption, { color: soft, flexShrink: 1 }]}>{status}</Text>
          </View>
        </View>
      </Pressable>
      {bell ? (
        <Pressable onPress={() => router.push("/notifications")} accessibilityRole="button" accessibilityLabel="Notifications" hitSlop={6}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: dark ? "#FFFFFF1F" : t.subtle, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="notifications-outline" size={22} color={fg} />
        </Pressable>
      ) : null}
      <SwitchSheet open={open} onClose={() => setOpen(false)} />
    </View>
  );
}

/** Header of the main tabs: the open business, then the screen's name. */
export function TabHeader({ title }: { title: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: t.bg, paddingTop: insets.top + space.sm, paddingHorizontal: space.lg }}>
      <View style={{ flexDirection: "row", paddingBottom: space.sm, borderBottomWidth: 1, borderBottomColor: t.border }}><BusinessBar /></View>
      <Text accessibilityRole="header" style={[type.title, { color: t.text, marginVertical: space.sm }]}>{title}</Text>
    </View>
  );
}
