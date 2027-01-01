"use strict";
const $ = (id) => document.getElementById(id);
const base = location.pathname.replace(/\/+$/, "");
let page = null;

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
function show(id, text) { $(id).textContent = text; $(id).hidden = !text; }

function star() {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z");
  p.setAttribute("stroke-linejoin", "round"); s.append(p); return s;
}

/** Radio pills. Tapping the chosen one again clears it, so an optional answer can be taken back. */
function pills(box, name, options) {
  for (const [value, label, cls] of options) {
    const input = el("input", { type: "radio", name, value });
    let was = false;
    input.addEventListener("pointerdown", () => { was = input.checked; });
    input.addEventListener("click", () => { if (was) input.checked = false; was = false; });
    box.append(el("label", { className: cls || "" }, input, label));
  }
}
const picked = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value;

function build() {
  document.title = `Review ${page.title}`;
  $("title").textContent = page.title;
  for (let i = 1; i <= 5; i++) {
    const input = el("input", { type: "radio", name: "rating", value: String(i), ariaLabel: `${i} star${i > 1 ? "s" : ""}` });
    input.addEventListener("change", () => [...$("stars").children].forEach((l, k) => l.classList.toggle("on", k < i)));
    $("stars").append(el("label", {}, input, star()));
  }
  pills($("services"), "service", page.services.map((s) => [s, s]));
  pills($("areas"), "area", page.areas.map((s) => [s, s]));
  page.topics.forEach((t, i) => {
    const p = el("div", { className: "pick", role: "radiogroup", ariaLabel: t });
    pills(p, `topic${i}`, [["good", "Good"], ["better", "Could be better", "low"]]);
    $("topics").append(el("div", { className: "topic" }, el("span", {}, t), p));
  });
  $("serviceBox").hidden = !page.services.length;
  $("areaBox").hidden = page.areas.length < 2; // one location needs no question
  $("topicBox").hidden = !page.topics.length;
  $("helpBox").hidden = !page.aiHelp;
  $("language").value = page.language;
  $("status").hidden = true; $("form").hidden = false;
}

function openGoogle(message) {
  fetch(`${base}/opened-google`, { method: "POST" , keepalive: true }).catch(() => {});
  // Without a review link: the business on Google Maps, or plain Google Maps for a made-up sample business.
  const url = page.googleReviewUrl || (page.sample ? "https://www.google.com/maps" : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([page.title, page.areas[0]].filter(Boolean).join(" "))}`);
  show("done", page.googleReviewUrl ? message : page.sample ? `${message} This is a sample business, so Google Maps opens instead of a review box.` : `${message} Find the business on Google Maps, then choose Write a review.`);
  $("done").scrollIntoView({ block: "center" });
  setTimeout(() => { location.href = url; }, 2000); // time to read what to do next
}

$("help").addEventListener("click", async (e) => {
  e.preventDefault(); show("error", "");
  const rating = Number(picked("rating"));
  if (!rating) return show("error", "Please choose your stars first.");
  const mark = (v) => page.topics.filter((_, i) => picked(`topic${i}`) === v);
  const body = { rating, service: picked("service"), area: page.areas.length > 1 ? picked("area") : undefined,
    good: mark("good"), better: mark("better"), words: $("words").value.trim(), language: $("language").value, length: $("length").value, confirmed: $("confirmed").checked };
  if (!body.good.length && !body.better.length && body.words.length < 3) return show("error", "Mark at least one point, or write a few words first.");
  if (!body.confirmed) return show("error", "Please tick the box to confirm this is your own real experience.");
  $("help").disabled = true; $("help").textContent = "Writing…";
  try {
    const res = await fetch(`${base}/help`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "Something went wrong. Please try again.");
    $("draft").value = d.text;
    $("draftHint").textContent = d.ai ? "Written by AI from your answers. Change anything that isn't right." : "These are your answers in short. Edit them as you like.";
    $("draftBox").hidden = false; $("help").className = "quiet"; $("draftBox").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  } catch (err) { show("error", err instanceof TypeError ? "No connection. Please try again." : err.message); }
  finally { $("help").disabled = false; $("help").textContent = $("draftBox").hidden ? "Put my answers into words" : "Write it again"; }
});

$("copy").addEventListener("click", async (e) => {
  e.preventDefault(); show("error", "");
  const text = $("draft").value.trim();
  if (!text) return show("error", "Your review is empty.");
  let ok = true;
  try { await navigator.clipboard.writeText(text); } catch { $("draft").select(); ok = document.execCommand("copy"); }
  if (!ok) return show("error", "Couldn't copy. Press and hold the text to copy it, then use the button below.");
  openGoogle("Copied. Opening Google. Paste your review there, choose your stars and post.");
});
$("skip").addEventListener("click", (e) => { e.preventDefault(); openGoogle("Opening Google…"); });

(async () => {
  try {
    const res = await fetch(`${base}/data`);
    const d = await res.json();
    if (!res.ok) throw new Error(d.error);
    page = d; build();
  } catch (e) { show("status", e instanceof TypeError ? "No connection. Please check your internet and reload." : e.message || "Something went wrong. Please reload."); }
})();
