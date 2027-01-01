import { useCallback, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { radius, space, type, useTheme } from "../../lib/theme";
import { Badge, Button, Card, Chips, ErrorNotice, Field, Loading, Notice, SectionHeader, Segmented } from "../../components/ui";
import { TOPIC_LABEL, when } from "../../lib/posts";
import { DateTimeField } from "../../components/DateTimeField";
import { ReportAi } from "../../components/ReportAi";

const TOPICS = [["STANDARD", "Update"], ["OFFER", "Offer"], ["EVENT", "Event"]] as const;
const TOPIC_TILES = [["STANDARD", "Update", "News or a tip", "megaphone-outline"], ["OFFER", "Offer", "A deal with dates", "pricetag-outline"], ["EVENT", "Event", "Something on a day", "calendar-outline"]] as const;
const CTAS = [["NONE", "No button"], ["CALL", "Call"], ["BOOK", "Book"], ["LEARN_MORE", "Learn more"], ["ORDER", "Order"], ["SHOP", "Shop"], ["SIGN_UP", "Sign up"]] as const;
type Topic = (typeof TOPICS)[number][0];
type CtaOpt = (typeof CTAS)[number][0];

/** "2026-12-24 18:00" (India time) <-> ISO. */
const toIso = (s: string) => { const m = s.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})$/); return m ? `${m[1]}T${m[2].padStart(2, "0")}:${m[3]}:00+05:30` : null; };
const fromIso = (iso?: string | null) => iso ? new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString().slice(0, 16).replace("T", " ") : "";

export default function PostEditor() {
  const t = useTheme();
  const { user } = useAuth();
  const cid = user!.clientId!;
  const params = useLocalSearchParams<{ id?: string }>();
  const [locations, setLocations] = useState<any[]>([]);
  const [post, setPost] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // compose
  const [loc, setLoc] = useState("");
  const [topic, setTopic] = useState<Topic>("STANDARD");
  const [brief, setBrief] = useState("");
  const [manual, setManual] = useState(false);
  // edit
  const [f, setF] = useState<any>({});
  const [cta, setCta] = useState<CtaOpt>("NONE");
  const [schedule, setSchedule] = useState("");

  const fill = (p: any, isSaved = true) => {
    if (isSaved) setPost(p);
    setF({ summary: p.summary ?? "", cta_url: p.cta_url ?? "", event_title: p.event_title ?? "", start: fromIso(p.event_start), end: fromIso(p.event_end),
      offer_coupon: p.offer_coupon ?? "", offer_terms: p.offer_terms ?? "", media_url: p.media_url ?? "", topic_type: p.topic_type, image_idea: p.image_idea });
    setCta((p.cta_type ?? "NONE") as CtaOpt);
    setSchedule(fromIso(p.scheduled_at));
  };

  useFocusEffect(useCallback(() => {
    let live = true;
    (async () => {
      setLoading(true); setError(null); setPost(null); setManual(false); setBrief("");
      try {
        const locs = (await api<any[]>(`/clients/${cid}/locations`)).filter((l) => l.is_managed);
        if (!live) return;
        setLocations(locs); setLoc(locs[0]?.id ?? "");
        if (params.id) {
          const all = await api<any[]>(`/clients/${cid}/posts?status=all`);
          const p = all.find((x) => x.id === params.id);
          if (p) fill(p); else setError("This post no longer exists.");
        }
      } catch (e: any) { setError(e.message); } finally { if (live) setLoading(false); }
    })();
    return () => { live = false; };
  }, [cid, params.id]));

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }

  const fields = () => {
    const needsDates = f.topic_type !== "STANDARD";
    const start = f.start ? toIso(f.start) : null, end = f.end ? toIso(f.end) : null;
    if (needsDates && ((f.start && !start) || (f.end && !end))) throw new Error("Choose the start and end dates again");
    return {
      topic_type: f.topic_type, summary: f.summary, cta_type: cta === "NONE" ? null : cta, cta_url: cta === "NONE" || cta === "CALL" ? "" : f.cta_url,
      event_title: needsDates ? f.event_title || null : null, event_start: needsDates ? start : null, event_end: needsDates ? end : null,
      offer_coupon: f.topic_type === "OFFER" ? f.offer_coupon || null : null, offer_terms: f.topic_type === "OFFER" ? f.offer_terms || null : null, media_url: f.media_url,
    };
  };

  const save = async () => {
    if (!f.summary?.trim()) throw new Error("Write the post text first");
    if (post) { fill({ ...await api(`/posts/${post.id}`, { method: "PUT", body: fields() }), image_idea: f.image_idea }); return post.id as string; }
    const p = await api(`/clients/${cid}/posts`, { method: "POST", body: { ...fields(), locationId: loc } });
    fill(p); return p.id as string;
  };

  if (loading) return <Loading />;
  if (!locations.length && !post) {
    return <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg }}>
      <Notice tone="rating" text="Connect Google and choose a location first. Posts are published to a Business Profile location." />
      <Button title="Connect Google" icon="link-outline" onPress={() => router.push("/google")} />
    </ScrollView>;
  }

  // ---------- Step 1: tell the AI what the post is about ----------
  if (!post && !manual) {
    return (
      <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Text style={[type.body, { color: t.muted }]}>Say what it's about in a few words. AI writes a draft from your business details, and you check it before it goes to Google.</Text>
        {locations.length > 1 ? (<><SectionHeader title="Location" /><Chips options={locations.map((l) => [l.id, l.title] as const)} value={loc} onChange={setLoc} /></>) : null}
        <SectionHeader title="What kind of post?" />
        <View style={{ flexDirection: "row", gap: space.sm }} accessibilityRole="radiogroup">
          {TOPIC_TILES.map(([v, title, text, icon]) => {
            const on = v === topic;
            return (
              <Pressable key={v} onPress={() => setTopic(v)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${title}: ${text}`}
                style={{ flex: 1, minHeight: 112, padding: space.md, borderRadius: radius.md, borderWidth: on ? 2 : 1, margin: on ? 0 : 1, borderColor: on ? t.link : t.borderStrong, backgroundColor: on ? t.tint(t.electric) : t.card }}>
                <Ionicons name={icon} size={24} color={t.navActive} />
                <Text style={[type.heading, { color: t.text, marginTop: space.sm }]}>{title}</Text>
                <Text style={[type.caption, { color: t.muted, lineHeight: 17 }]}>{text}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ height: space.xs }} />
        <Field label="What is the post about?" value={brief} onChangeText={setBrief} multiline maxLength={1000}
          placeholder={topic === "OFFER" ? "e.g. Diwali offer: teeth cleaning at Rs 499 till 31 October" : topic === "EVENT" ? "e.g. Free dental check-up camp for kids on Sunday 9 am to 1 pm" : "e.g. Remind people to get a check-up every 6 months"}
          hint="AI uses only the facts you write here. It never makes up prices or dates." />
        {error ? <ErrorNotice text={error} /> : null}
        <Button title={busy ? "Writing…" : "Write with AI"} icon="sparkles" disabled={busy || brief.trim().length < 5}
          onPress={() => run(async () => fill(await api(`/clients/${cid}/posts/ai-draft`, { method: "POST", body: { locationId: loc, topicType: topic, brief } })))} />
        <Button title="Write it myself" variant="ghost" onPress={() => { setManual(true); fill({ topic_type: topic, summary: "" }, false); }} />
      </ScrollView>
    );
  }

  // ---------- Step 2: edit, then publish or schedule ----------
  const published = post?.status === "published" || post?.status === "publishing";
  const set = (k: string) => (v: string) => setF({ ...f, [k]: v });
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
        <Badge label={TOPIC_LABEL[f.topic_type] ?? "Update"} tone="brand" />
        {post ? <Badge label={post.status === "scheduled" ? `Scheduled ${when(post.scheduled_at)}` : post.status === "published" ? `Published ${when(post.published_at)}` : post.status === "failed" ? "Failed" : "Draft"}
          tone={post.status === "published" ? "success" : post.status === "failed" ? "attention" : post.status === "scheduled" ? "rating" : "primary"} /> : null}
        {post?.source === "ai" ? <Badge label="Written with AI" tone="primary" /> : null}
        {post?.is_mock ? <Badge label="Sample data" tone="rating" /> : null}
      </View>
      {post?.source === "ai" && post.status !== "published" ? <ReportAi kind="post" content={f.summary || post.summary || ""} clientId={cid} /> : null}
      {post?.needs_review_reason ? <Notice tone="attention" text={`Please check this draft: ${post.needs_review_reason}. Edit it, or publish if you are sure it is correct.`} /> : null}
      {post?.status === "failed" && post.error ? <ErrorNotice text={`Google did not accept this post: ${post.error}`} /> : null}
      {error ? <ErrorNotice text={error} /> : null}

      {published ? (
        <Card><Text style={[type.body, { color: t.text }]}>{post.summary}</Text>
          {post.search_url ? <Text style={[type.caption, { color: t.muted, marginTop: space.sm }]}>Live on Google</Text> : null}</Card>
      ) : (<>
        {!post ? <Segmented options={TOPICS} value={f.topic_type} onChange={(v) => setF({ ...f, topic_type: v })} /> : null}
        <Field label="Post text" value={f.summary} onChangeText={set("summary")} multiline maxLength={1500} hint={`${f.summary?.length ?? 0} / 1500 characters`} />
        {f.image_idea ? <Notice icon="camera-outline" tone="primary" text={`Photo idea: ${f.image_idea}`} /> : null}
        {f.topic_type !== "STANDARD" ? (<>
          <Field label={f.topic_type === "OFFER" ? "Offer title" : "Event title"} value={f.event_title} onChangeText={set("event_title")} maxLength={58} />
          <DateTimeField label="Starts" value={f.start} onChange={set("start")} defaultTime="09:00" started />
          <DateTimeField label="Ends" value={f.end} onChange={set("end")} defaultTime="20:00" />
        </>) : null}
        {f.topic_type === "OFFER" ? (<>
          <Field label="Coupon code (optional)" value={f.offer_coupon} onChangeText={set("offer_coupon")} maxLength={58} />
          <Field label="Terms and conditions" value={f.offer_terms} onChangeText={set("offer_terms")} multiline maxLength={1000} />
        </>) : null}
        <SectionHeader title="Button on the post" />
        <Chips options={CTAS} value={cta} onChange={setCta} />
        {cta !== "NONE" && cta !== "CALL" ? <Field label="Button link" value={f.cta_url} onChangeText={set("cta_url")} keyboardType="url" placeholder="https://" /> : null}
        {cta === "CALL" ? <Text style={[type.caption, { color: t.muted }]}>Google uses the phone number on your Business Profile.</Text> : null}
        <Field label="Photo link (optional)" value={f.media_url} onChangeText={set("media_url")} keyboardType="url" placeholder="https://… .jpg" hint="Uploading a photo from your phone is coming next." />

        <Button title="Publish now" icon="paper-plane" disabled={busy}
          onPress={() => run(async () => { const pid = await save(); fill(await api(`/posts/${pid}/publish`, { method: "POST", body: { approve: true } })); })} />
        <Card>
          <Text style={[type.heading, { color: t.text }]}>Schedule for later</Text>
          <Text style={[type.caption, { color: t.muted, marginTop: 2, marginBottom: space.md }]}>India time. The server publishes it at that time, even if your phone is off.</Text>
          <DateTimeField label="Date and time" value={schedule} onChange={setSchedule} />
          <Button title="Schedule" icon="time-outline" variant="secondary" disabled={busy || !toIso(schedule)}
            onPress={() => run(async () => { const pid = await save(); fill(await api(`/posts/${pid}/publish`, { method: "POST", body: { approve: true, scheduledAt: toIso(schedule) } })); })} />
        </Card>
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <View style={{ flex: 1 }}><Button title="Save draft" icon="save-outline" variant="secondary" disabled={busy} onPress={() => run(async () => { await save(); })} /></View>
          {post?.status === "scheduled" ? <View style={{ flex: 1 }}><Button title="Unschedule" variant="secondary" disabled={busy}
            onPress={() => run(async () => fill(await api(`/posts/${post.id}/unschedule`, { method: "POST" })))} /></View> : null}
        </View>
        {post ? <Button title="Delete post" icon="trash-outline" variant="ghost" disabled={busy} onPress={() => {
          const del = () => run(async () => { await api(`/posts/${post.id}`, { method: "DELETE" }); router.navigate("/posts"); });
          if (Platform.OS === "web") return void del();
          Alert.alert("Delete this post?", "It has not been published, so nothing changes on Google.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: del }]);
        }} /> : null}
      </>)}
    </ScrollView>
  );
}
