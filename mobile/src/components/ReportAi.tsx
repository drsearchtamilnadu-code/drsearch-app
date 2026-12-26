import { useState } from "react";
import { Pressable, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "../lib/api";
import { type, useTheme } from "../lib/theme";

/** Lets people flag offensive or wrong AI-generated text (Google Play AI-generated content policy). */
export function ReportAi({ kind, content, clientId }: { kind: "review_reply" | "post" | "keywords" | "services"; content: string; clientId?: string }) {
  const t = useTheme();
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  if (state === "done") return <Text style={[type.caption, { color: t.muted }]}>Reported. Thanks, our team will check it.</Text>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Report this AI-generated text" disabled={state === "sending"} hitSlop={10}
      onPress={async () => {
        setState("sending");
        try { await api("/ai-reports", { method: "POST", body: { kind, content: content.slice(0, 5000), clientId, reason: "Flagged by user in app" } }); setState("done"); }
        catch { setState("error"); }
      }}
      style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", minHeight: 32 }}>
      <Ionicons name="flag-outline" size={14} color={t.muted} />
      <Text style={[type.caption, { color: t.muted, fontWeight: "600" }]}>{state === "error" ? "Couldn't send. Tap to retry" : "Report AI content"}</Text>
    </Pressable>
  );
}
