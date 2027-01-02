import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { radius, space, type, useTheme } from "../../lib/theme";
import { ReportAi } from "../../components/ReportAi";
import { Badge, Button, Card, Chips, Empty, ErrorNotice, Field, IconWell, Notice, SectionHeader, Segmented, BottomBar } from "../../components/ui";

type Svc = { displayName: string; description?: string; serviceTypeId?: string | null };
const KIND: Record<string, string> = { service: "Services", problem: "Problems people search", local: "Local searches", audience: "Who it's for" };

export default function Services() {
  const t = useTheme();
  const { user } = useAuth();
  const cid = user!.clientId!;
  const [tab, setTab] = useState<"services" | "keywords">("services");
  const [locations, setLocations] = useState<any[]>([]);
  const [loc, setLoc] = useState("");
  const [section, setSection] = useState<any>(null);
  const [list, setList] = useState<Svc[]>([]);
  const [dirty, setDirty] = useState(false);
  const [ideas, setIdeas] = useState<any[]>([]);
  const [adding, setAdding] = useState<Svc | null>(null);
  const [editing, setEditing] = useState<number | null>(null); // place in the list of the service being edited
  const [kw, setKw] = useState<any[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [newKw, setNewKw] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what); setError(null); setMsg(null);
    try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };
  const loadSection = async (id: string) => {
    const s = await api(`/locations/${id}/services`);
    setSection(s); setList(s.services.map((x: any) => ({ displayName: x.displayName, description: x.description ?? "", serviceTypeId: x.serviceTypeId ?? null })));
    setDirty(false); setIdeas([]); setAdding(null); setEditing(null);
  };
  const setKeywords = (rows: any[]) => { setKw(rows); setPicked(new Set(rows.filter((k) => k.selected).map((k) => k.id))); };

  useFocusEffect(useCallback(() => {
    run("load", async () => {
      const locs = (await api<any[]>(`/clients/${cid}/locations`)).filter((l) => l.is_managed);
      setLocations(locs);
      const first = locs.find((l) => l.id === loc)?.id ?? locs[0]?.id ?? "";
      setLoc(first);
      setKeywords(await api<any[]>(`/clients/${cid}/keywords`));
      if (first) await loadSection(first);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid]));

  const header = (
    <View style={{ gap: space.md }}>
      <Segmented options={[["services", "Services"], ["keywords", "Keywords"]] as const} value={tab} onChange={setTab} />
      {error ? <ErrorNotice text={error} /> : null}
      {msg ? <Notice tone="success" icon="checkmark-circle" text={msg} /> : null}
    </View>
  );

  const closeForm = () => { setAdding(null); setEditing(null); };
  const form = adding ? (
          <Card>
            <Field label="Service name" value={adding.displayName} onChangeText={(v) => setAdding({ ...adding, displayName: v })} maxLength={120} />
            <Field label="Short description" value={adding.description ?? ""} onChangeText={(v) => setAdding({ ...adding, description: v })} multiline maxLength={300}
              hint={`${adding.description?.length ?? 0} of 300. Leave out prices and phone numbers.`} />
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}><Button compact title={editing === null ? "Add to list" : "Done"} icon={editing === null ? "add" : "checkmark"} disabled={adding.displayName.trim().length < 2}
                onPress={() => { const s = { ...adding, displayName: adding.displayName.trim() }; setList(editing === null ? [...list, s] : list.map((x, j) => (j === editing ? s : x))); closeForm(); setDirty(true); }} /></View>
              <View style={{ flex: 1 }}><Button compact title="Cancel" variant="secondary" onPress={closeForm} /></View>
            </View>
          </Card>
  ) : null;

  if (tab === "keywords") {
    const groups = Object.keys(KIND).map((k) => [k, kw.filter((x) => x.kind === k)] as const).filter(([, v]) => v.length);
    return (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {header}
        <Text style={[type.body, { color: t.muted }]}>Tick the words that are true for your business. AI works only the ticked ones into your posts and services.</Text>
        <Button title={busy === "kw" ? "Thinking…" : kw.length ? "Suggest more with AI" : "Suggest keywords with AI"} icon="sparkles" disabled={!!busy}
          onPress={() => run("kw", async () => setKeywords(await api<any[]>(`/clients/${cid}/keywords/suggest`, { method: "POST" })))} />
        {kw.length ? <ReportAi kind="keywords" content={kw.map((r) => r.keyword).join(", ")} clientId={cid} /> : null}
        {kw.length === 0 ? <Empty icon="key-outline" title="No keywords yet" hint="The AI looks at your category, city, services and reviews to suggest what customers search for." /> : null}
        {groups.map(([k, rows]) => (
          <View key={k} style={{ gap: space.sm }}>
            <SectionHeader title={KIND[k]} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {rows.map((r) => {
                const on = picked.has(r.id);
                return (
                  <Pressable key={r.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityHint={r.reason}
                    onPress={() => { const n = new Set(picked); if (on) n.delete(r.id); else n.add(r.id); setPicked(n); }}
                    style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: space.md, minHeight: 44, borderRadius: radius.pill,
                      backgroundColor: on ? t.navActive : t.card, borderWidth: 1, borderColor: on ? t.navActive : t.borderStrong }}>
                    <Ionicons name={on ? "checkmark-circle" : "add-circle-outline"} size={16} color={on ? t.card : t.muted} />
                    <Text style={[type.label, { color: on ? t.card : t.text }]}>{r.keyword}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        <SectionHeader title="Add your own" />
        <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
          <TextInput value={newKw} onChangeText={setNewKw} placeholder="e.g. emergency dentist madurai" placeholderTextColor={t.muted} maxLength={60}
            style={[type.body, { flex: 1, minWidth: 0, backgroundColor: t.card, borderWidth: 1.5, borderColor: t.borderStrong, color: t.text, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: 10 }]} />
          <Button compact title="Add" disabled={newKw.trim().length < 2 || !!busy}
            onPress={() => run("kwsave", async () => { setKeywords(await api<any[]>(`/clients/${cid}/keywords`, { method: "PUT", body: { selected: [...picked], add: [newKw.trim()] } })); setNewKw(""); })} />
        </View>
        <Text style={[type.caption, { color: t.muted }]}>Google has no keyword box. Keywords help by appearing naturally in your description, services and posts. Stuffing them in can get a profile penalised.</Text>
      </ScrollView>
      {kw.length ? <BottomBar><Button title={busy === "kwsave" ? "Saving…" : `Save ${picked.size} keyword${picked.size === 1 ? "" : "s"}`} icon="checkmark" disabled={!!busy}
          onPress={() => run("kwsave", async () => { setKeywords(await api<any[]>(`/clients/${cid}/keywords`, { method: "PUT", body: { selected: [...picked] } })); setMsg("Keywords saved. New AI posts and service ideas will use them."); })} /></BottomBar> : null}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
    <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, gap: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
      {header}
      {!locations.length && busy !== "load" ? (<>
        <Empty icon="pricetags-outline" title="Connect Google first" hint="Your Services section lives on your Business Profile. Connect Google and choose a location to edit it here." />
        <Button title="Connect Google" icon="link-outline" onPress={() => router.push("/google")} />
      </>) : null}
      {locations.length > 1 ? <Chips options={locations.map((l) => [l.id, l.title] as const)} value={loc} onChange={(v) => { setLoc(v); run("load", () => loadSection(v)); }} /> : null}
      {section ? (<>
        {section.is_mock ? <Notice icon="flask-outline" text="Sample data. Changes are not sent to Google yet." /> : null}
        <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <IconWell name="pricetags-outline" tone="brand" size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[type.caption, { color: t.muted }]}>Primary category on Google</Text>
            <Text style={[type.heading, { color: t.text, marginTop: 2 }]}>{section.primaryCategory?.displayName ?? "Not set"}</Text>
          </View>
          <Badge label={`${list.length} services`} tone="brand" center />
        </Card>
        <SectionHeader title="Your services" />
        {list.map((s, i) => i === editing ? <View key={`${s.displayName}-${i}`}>{form}</View> : (
          <Card key={`${s.displayName}-${i}`}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Text style={[type.heading, { color: t.text }]}>{s.displayName}</Text>
                {s.description ? <Text style={[type.body, { color: t.muted, marginTop: 2 }]}>{s.description}</Text> : null}
              </View>
              <Pressable onPress={() => { setAdding({ ...s }); setEditing(i); }} accessibilityRole="button" accessibilityLabel={`Edit ${s.displayName}`} hitSlop={4} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="create-outline" size={20} color={t.navActive} />
              </Pressable>
              <Pressable disabled={editing !== null} onPress={() => { setList(list.filter((_, j) => j !== i)); setDirty(true); }} accessibilityRole="button" accessibilityLabel={`Remove ${s.displayName}`} hitSlop={4} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="trash-outline" size={20} color={t.muted} />
              </Pressable>
            </View>
          </Card>
        ))}
        {adding ? (editing === null ? form : null) : <Button title="Add a service" icon="add" variant="secondary" onPress={() => setAdding({ displayName: "", description: "" })} />}

        <Button title={busy === "ideas" ? "Thinking…" : "Suggest services with AI"} icon="sparkles" variant="secondary" disabled={!!busy}
          onPress={() => run("ideas", async () => { const r = await api(`/locations/${loc}/services/suggest`, { method: "POST" }); setIdeas(r.suggestions);
            if (!r.suggestions.length) setMsg("No new ideas. Your list already covers the usual services."); })} />
        {ideas.map((s) => (
          <Card key={s.name} style={{ borderWidth: 1.5, borderColor: t.primary, borderStyle: "dashed" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons name="sparkles" size={14} color={t.navActive} />
              <Text style={[type.caption, { color: t.navActive, fontWeight: "700" }]}>AI idea: {s.reason}</Text>
            </View>
            <Text style={[type.heading, { color: t.text, marginTop: space.xs }]}>{s.name}</Text>
            <Text style={[type.body, { color: t.muted, marginTop: 2 }]}>{s.description}</Text>
            <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.md }}>
              <View style={{ flex: 1 }}><Button compact title="Add" icon="add" onPress={() => { setList([...list, { displayName: s.name, description: s.description }]); setIdeas(ideas.filter((x) => x !== s)); setDirty(true); }} /></View>
              <View style={{ flex: 1 }}><Button compact title="Skip" variant="secondary" onPress={() => setIdeas(ideas.filter((x) => x !== s))} /></View>
            </View>
            <View style={{ marginTop: space.sm }}><ReportAi kind="services" content={`${s.name}: ${s.description}`} clientId={cid} /></View>
          </Card>
        ))}
      </>) : null}
    </ScrollView>
    {section && dirty ? <BottomBar>
        <Text style={[type.caption, { color: t.muted }]}>{adding ? "Finish editing above, then save." : "These changes are not on Google yet."}</Text>
        <Button title={busy === "save" ? "Saving…" : "Save to Google"} icon="cloud-upload-outline" disabled={!!adding || !!busy}
          onPress={() => run("save", async () => {
            const s = await api(`/locations/${loc}/services`, { method: "PUT", body: { services: list.map((x) => ({ displayName: x.displayName, description: x.description || undefined, serviceTypeId: x.serviceTypeId ?? null })) } });
            setSection(s); setList(s.services.map((x: any) => ({ displayName: x.displayName, description: x.description ?? "", serviceTypeId: x.serviceTypeId ?? null })));
            setDirty(false); setMsg("Saved. Google may take a little while to review and show the changes.");
          })} />
    </BottomBar> : null}
    </View>
  );
}
