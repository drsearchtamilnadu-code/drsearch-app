import { useCallback, useState } from "react";
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Clipboard from "expo-clipboard";
import { router, useFocusEffect } from "expo-router";
import { api, isDemo } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { radius, space, type, useTheme } from "../../lib/theme";
import { Button, Card, Chips, Empty, ErrorNotice, Field, Loading, Notice, SectionHeader } from "../../components/ui";

type Language = "en" | "ta" | "tanglish" | "hi";
const LANGUAGES = [["en", "English"], ["ta", "தமிழ்"], ["tanglish", "Tanglish"], ["hi", "हिन्दी"]] as const;
interface ReviewPage {
  title: string; url: string; posterUrl: string; googleReviewUrl: string | null; services: string[]; topics: string[]; areas: string[]; language: Language;
  isMock: boolean; last30Days: { opens: number; drafts: number; google: number };
}
const samplePoster = require("../../../assets/sample-poster.png");

/** Removable pills with an add box. Used for services, experiences and locations. */
function EditList({ items, onChange, placeholder, max, maxItems }: { items: string[]; onChange(v: string[]): void; placeholder: string; max: number; maxItems: number }) {
  const t = useTheme();
  const [text, setText] = useState("");
  const value = text.trim().replace(/\s+/g, " ");
  const can = value.length >= 2 && items.length < maxItems && !items.some((x) => x.toLowerCase() === value.toLowerCase());
  const add = () => { if (can) { onChange([...items, value]); setText(""); } };
  return (
    <View style={{ gap: space.md }}>
      {items.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {items.map((x) => (
            <Pressable key={x} onPress={() => onChange(items.filter((y) => y !== x))} accessibilityRole="button" accessibilityLabel={`Remove ${x}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%", minHeight: 40, paddingLeft: 14, paddingRight: 10, borderRadius: radius.pill, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
              <Text style={[type.label, { color: t.text, flexShrink: 1 }]}>{x}</Text>
              <Ionicons name="close" size={16} color={t.muted} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={add} submitBehavior="submit" placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor={t.muted} maxLength={max}
          style={[type.body, { flex: 1, minWidth: 0, backgroundColor: t.subtle, color: t.text, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: 12 }]} />
        <Button compact title="Add" variant="secondary" disabled={!can} onPress={add} />
      </View>
    </View>
  );
}

export default function GetReviews() {
  const t = useTheme();
  const cid = useAuth().user!.clientId!;
  const [locations, setLocations] = useState<{ id: string; title: string }[] | null>(null);
  const [loc, setLoc] = useState("");
  const [page, setPage] = useState<ReviewPage | null>(null);
  const [link, setLink] = useState("");
  const [lists, setLists] = useState({ services: [] as string[], topics: [] as string[], areas: [] as string[], language: "en" as Language });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>("load");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what); setError(null); setSaved(null);
    try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };
  const show = (p: ReviewPage) => { setPage(p); setLink(p.googleReviewUrl ?? ""); setLists({ services: p.services, topics: p.topics, areas: p.areas, language: p.language }); setDirty(false); };
  const open = async (id: string) => { setLoc(id); setPage(null); show(await api<ReviewPage>(`/locations/${id}/review-page`)); };
  const edit = (part: Partial<typeof lists>) => { setLists((l) => ({ ...l, ...part })); setDirty(true); setSaved(null); };

  useFocusEffect(useCallback(() => {
    if (dirty) return; // coming back to the screen must not throw away unsaved changes
    run("load", async () => {
      const locs = (await api<any[]>(`/clients/${cid}/locations`)).filter((l) => l.is_managed);
      setLocations(locs);
      const first = locs.find((l) => l.id === loc)?.id ?? locs[0]?.id;
      if (first) await open(first);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid]));

  if (busy === "load" && !page) return <Loading />;
  if (locations && !locations.length) return (
    <View style={{ flex: 1, backgroundColor: t.bg, padding: space.lg }}>
      <Empty icon="qr-code-outline" title="Connect Google first" hint="Your review poster and link are made from your Google Business Profile." />
      <Button title="Connect Google" icon="link-outline" onPress={() => router.push("/google")} />
    </View>
  );
  if (!page) return (
    <View style={{ flex: 1, backgroundColor: t.bg, padding: space.lg }}>
      <ErrorNotice text={error ?? "Could not load your review page."} />
      <Button title="Try again" icon="refresh" variant="secondary" onPress={() => run("load", async () => {
        const locs = (await api<any[]>(`/clients/${cid}/locations`)).filter((l) => l.is_managed);
        setLocations(locs); if (locs[0]) await open(loc || locs[0].id);
      })} />
    </View>
  );

  const message = `Thank you for choosing ${page.title}. How did we do? Please share your honest review here: ${page.url}`;
  const openUrl = (url: string) => Linking.openURL(url).catch(() => setError("Could not open this on your phone."));
  const demoOnly = () => setError("This works in the installed app. The preview uses sample data.");

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {locations!.length > 1 ? <Chips options={locations!.map((l) => [l.id, l.title.replace(/^\[MOCK\]\s*/, "")] as const)} value={loc}
          onChange={(v) => { if (v === loc) return; if (dirty) return setError("Save your changes before you switch location."); run("load", () => open(v)); }} /> : null}
        {error ? <ErrorNotice text={error} /> : null}
        {!page.googleReviewUrl ? <Notice tone="attention" text="Add your Google review link below. Until then, customers can't go straight to your Google reviews." /> : null}

        <Card style={{ alignItems: "center", gap: space.lg }}>
          <Image source={isDemo() ? samplePoster : { uri: page.posterUrl }} accessibilityLabel={`Review poster for ${page.title} with a QR code`} resizeMode="contain"
            style={{ width: 220, aspectRatio: 1240 / 1748, borderRadius: radius.sm, backgroundColor: t.subtle }} />
          <View style={{ alignSelf: "stretch" }}>
            <Button title="Download poster" icon="download-outline" onPress={() => isDemo() ? demoOnly() : openUrl(`${page.posterUrl}?download`)} />
          </View>
        </Card>

        <Card style={{ gap: space.md }}>
          <Text style={[type.heading, { color: t.text }]}>Your review link</Text>
          <Text selectable style={[type.body, { color: t.text, backgroundColor: t.subtle, borderRadius: radius.md, padding: space.md, overflow: "hidden" }]}>{page.url}</Text>
          <Button title={copied ? "Copied" : "Copy link"} icon={copied ? "checkmark" : "copy-outline"} onPress={async () => {
            try { await Clipboard.setStringAsync(page.url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError("Could not copy. Press and hold the link to copy it."); }
          }} />
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <View style={{ flex: 1 }}><Button compact title="WhatsApp" icon="logo-whatsapp" variant="secondary" onPress={() => openUrl(`https://wa.me/?text=${encodeURIComponent(message)}`)} /></View>
            <View style={{ flex: 1 }}><Button compact title="Share" icon="share-social-outline" variant="secondary" onPress={() => { Share.share({ message }).catch(() => {}); }} /></View>
          </View>
          <Button compact title="See what customers see" icon="open-outline" variant="ghost" onPress={() => isDemo() ? demoOnly() : openUrl(page.url)} />
        </Card>

        <Card>
          <Text style={[type.label, { color: t.muted }]}>Last 30 days</Text>
          <View style={{ flexDirection: "row", marginTop: space.sm }}>
            {([["Page opened", page.last30Days.opens], ["Went to Google", page.last30Days.google]] as const).map(([label, n]) => (
              <View key={label} style={{ flex: 1 }}>
                <Text style={[type.title, { color: t.text }]}>{n}</Text>
                <Text style={[type.caption, { color: t.muted }]}>{label}</Text>
              </View>
            ))}
          </View>
        </Card>

        <SectionHeader title="Google review link" />
        <Field label="Link from your Google profile" value={link} onChangeText={(v) => { setLink(v); setDirty(true); setSaved(null); }} keyboardType="url" maxLength={500} placeholder="https://g.page/r/…/review"
          hint="On a computer, open your Business Profile, choose Read reviews, then Get more reviews, and copy the link." />

        <SectionHeader title="Services" />
        <EditList items={lists.services} onChange={(services) => edit({ services })} placeholder="Add a service" max={80} maxItems={30} />

        <SectionHeader title="Experiences" action={busy === "topics" ? "Thinking…" : "Suggest with AI"} onAction={() => { if (!busy) run("topics", async () => {
          const r = await api<{ topics: string[] }>(`/locations/${loc}/review-page/suggest-topics`, { method: "POST" });
          const fresh = r.topics.filter((x) => !lists.topics.some((y) => y.toLowerCase() === x.toLowerCase())).slice(0, 10 - lists.topics.length);
          if (fresh.length) edit({ topics: [...lists.topics, ...fresh] }); else setSaved("No new ideas. Your list already covers the usual points.");
        }); }} />
        <Text style={[type.body, { color: t.muted }]}>Customers mark each one “Good” or “Could be better”. Use neutral words, like “Waiting time”.</Text>
        <EditList items={lists.topics} onChange={(topics) => edit({ topics })} placeholder="Add an experience" max={40} maxItems={10} />

        <SectionHeader title="Locations" />
        <Text style={[type.body, { color: t.muted }]}>Customers choose one when you list two or more.</Text>
        <EditList items={lists.areas} onChange={(areas) => edit({ areas })} placeholder="Add a branch or area" max={60} maxItems={30} />

        <SectionHeader title="Review language" />
        <Text style={[type.body, { color: t.muted }]}>Chosen first on your customer page. Customers can change it.</Text>
        <Chips options={LANGUAGES} value={lists.language} onChange={(language) => edit({ language })} />

        <View style={{ height: space.sm }} />
        {error && dirty ? <ErrorNotice text={error} /> : null}
        {saved ? <Notice tone="success" icon="checkmark-circle" text={saved} /> : null}
        <Button title={busy === "save" ? "Saving…" : "Save changes"} icon="checkmark" disabled={!dirty || !!busy} onPress={() => run("save", async () => {
          show(await api<ReviewPage>(`/locations/${loc}/review-page`, { method: "PUT", body: { googleReviewUrl: link.trim(), ...lists } }));
          setSaved("Saved. Your customer page is updated. The poster and link stay the same.");
        })} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
