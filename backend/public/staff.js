"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const KEY = "drsearch_staff_token";
  let token = sessionStorage.getItem(KEY);
  const STATUS = { active: "Active", past_due: "Renewal failed", paused: "Paused", cancelled: "Ended", expired: "Ended" };

  function say(text, kind = "") {
    $("msg").textContent = text;
    $("msg").className = "msg " + kind;
    $("msg").hidden = !text;
    if (text) $("msg").scrollIntoView({ block: "nearest" });
  }

  async function api(path, body) {
    let res;
    try {
      res = await fetch(path, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch { throw new Error("No connection. Check your internet and try again."); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token) { signOut(); throw new Error("Please sign in again."); }
    if (!res.ok) throw new Error(data.error || (res.status === 429 ? "Too many tries. Please wait a few minutes." : "Something went wrong. Please try again."));
    return data;
  }

  function signOut() {
    token = null;
    sessionStorage.removeItem(KEY);
    $("app").hidden = $("signout").hidden = true;
    $("login").hidden = false;
  }

  async function load() {
    const clients = await api("/clients");
    const plans = await Promise.all(clients.map((c) => api(`/clients/${c.id}/subscription`)));
    $("login").hidden = true;
    $("app").hidden = $("signout").hidden = false;
    $("none").hidden = clients.length > 0;
    $("table").hidden = !clients.length;
    $("rows").replaceChildren(...clients.map((c, i) => {
      const s = plans[i].subscription;
      const tr = document.createElement("tr");
      for (const v of [c.business_name, c.city || "", c.status === "active" ? "Active" : "Suspended", s ? `${s.plan_name} (${STATUS[s.status] || s.status})` : "No plan"])
        tr.append(Object.assign(document.createElement("td"), { textContent: v }));
      const again = Object.assign(document.createElement("button"), { type: "button", textContent: "Let them choose again" });
      again.addEventListener("click", async () => {
        if (!confirm(`${c.business_name}: remove the chosen Google profile, with its reviews and posts in the app, so they can choose another one on the same plan?`)) return;
        again.disabled = true;
        try { await api(`/admin/clients/${c.id}/release-profile`, {}); say(`${c.business_name} can now choose a Google profile again.`, "ok"); }
        catch (e) { say(e.message, "error"); }
        again.disabled = false;
      });
      const td = document.createElement("td");
      td.append(again);
      tr.append(td);
      return tr;
    }));
  }

  /** Runs a form's work with its button disabled, so a double tap can't submit twice. */
  const onSubmit = (id, work) => $(id).addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = $(id).querySelector("button[type=submit]");
    button.disabled = true;
    try { await work(); } catch (err) { say(err.message, "error"); }
    button.disabled = false;
  });

  onSubmit("login", async () => {
    say("Signing in…");
    const r = await api("/auth/login", { email: $("email").value.trim(), password: $("password").value });
    if (r.user.role !== "super_admin") throw new Error("This page is for the DR.SEARCH admin only.");
    token = r.token;
    sessionStorage.setItem(KEY, token);
    $("password").value = "";
    say("");
    await load();
  });

  onSubmit("add", async () => {
    const v = (id) => $(id).value.trim();
    const name = v("businessName");
    await api("/admin/clients", {
      businessName: name, businessCategory: v("businessCategory") || undefined, city: v("city") || undefined,
      contactName: v("contactName"), email: v("clientEmail").toLowerCase(), password: $("clientPassword").value,
    });
    $("add").reset();
    await load();
    say(`${name} is added. They can now sign in to the app and the payment page.`, "ok");
  });

  $("signout").addEventListener("click", () => { signOut(); say(""); });
  if (token) load().catch((e) => say(e.message, "error"));
})();
