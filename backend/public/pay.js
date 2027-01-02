"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const KEY = "drsearch_pay_token";
  let token = sessionStorage.getItem(KEY);
  let cycle = "monthly";
  let plans = [];
  let state = null;

  const rupees = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const date = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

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
    for (const id of ["current", "choose", "history", "signout"]) $(id).hidden = true;
    $("login").hidden = false;
  }

  function planText(s) {
    const inIntro = s.intro_amount_inr && new Date(s.starts_at) > new Date();
    const price = s.amount_inr ? rupees(s.amount_inr) + (s.billing_cycle === "annual" ? " a year" : " a month") + ". " : "";
    const end = s.current_period_end ? date(s.current_period_end) : "";
    if (s.status === "active" && s.cancel_at_period_end) return `Cancelled. Your plan stays active until ${end}, and no more payments will be taken.`;
    if (s.status === "active" && inIntro) return `Active. Your ${s.intro_days ? s.intro_days + "-day trial" : "first month"} cost ${rupees(s.intro_amount_inr)}. From ${end}, ${rupees(s.amount_inr)} a month is taken automatically until you cancel.`;
    if (s.status === "active") return `Active. ${price}Renews automatically on ${end}.`;
    if (s.status === "past_due") return "Your last renewal payment did not go through. Razorpay may try again. If it keeps failing, cancel this plan and choose it again with another payment method.";
    if (s.status === "paused") return "Your plan is paused. Contact DR.SEARCH to restart it.";
    return `This plan ended${end ? " on " + end : ""}.`;
  }

  function render() {
    const s = state.subscription;
    const running = !!s && ["active", "past_due", "paused"].includes(s.status);
    $("login").hidden = true;
    $("signout").hidden = false;
    $("current").hidden = !s;
    if (s) {
      $("cur-name").textContent = `${state.business}: ${s.plan_name}`;
      $("cur-text").textContent = planText(s);
      $("cancel-area").hidden = !running || s.cancel_at_period_end;
      $("cancel").hidden = false;
      $("cancel-confirm").hidden = true;
      $("cancel-text").textContent = s.status === "active"
        ? `Your plan will stay active until ${date(s.current_period_end)}. After that it stops and no more payments are taken.`
        : "Your plan and its automatic payments will stop now.";
    }
    $("choose").hidden = running || state.confirming || !state.enabled;
    $("cycle").hidden = !plans.some((p) => p.annual_price_inr);
    $("choose-title").textContent = (plans.length === 1 ? "Start the plan for " : "Choose the plan for ") + state.business;
    $("plans").replaceChildren(...plans.filter(offered).map(planCard));
    $("history").hidden = !state.payments.length;
    $("rows").replaceChildren(...state.payments.map((p) => {
      const tr = document.createElement("tr");
      for (const v of [date(p.paid_at), p.plan_name, rupees(p.amount_paise / 100), p.id]) tr.append(Object.assign(document.createElement("td"), { textContent: v }));
      return tr;
    }));
    if (!state.enabled) say("Online payment isn't open yet. Please contact DR.SEARCH.");
    else if (state.confirming) say("Your payment is being confirmed. This page updates by itself.");
    else if (state.mode === "test") say("Test mode: no real money is taken.");
  }

  const offered = (p) => cycle === "monthly" || p.annual_price_inr;

  function planCard(p) {
    const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
    const intro = cycle === "monthly" && p.trial_price_inr;
    const price = cycle === "annual" ? p.annual_price_inr : intro || p.monthly_price_inr;
    const button = el("button", { className: "primary", type: "button", textContent: plans.length === 1 ? "Subscribe" : "Choose " + p.name });
    button.addEventListener("click", () => subscribe(p));
    return el("div", { className: "card" },
      el("h2", { textContent: p.name }),
      el("p", { className: "price", textContent: rupees(price) }),
      el("p", { className: "muted small", style: "margin:0", textContent: cycle === "annual" ? "per year" : intro ? `for a ${p.trial_days}-day trial. After ${p.trial_days} days ${rupees(p.monthly_price_inr)} is taken automatically, then every month until you cancel` : "per month" }),
      el("ul", {}, ...p.features.map((f) => el("li", { textContent: f }))),
      button);
  }

  async function refresh() { state = await api("/pay/status"); render(); }

  const busy = (on) => document.querySelectorAll("#plans button, #cancel-yes, .cycle button").forEach((b) => { b.disabled = on; });

  async function subscribe(p) {
    if (!window.Razorpay) return say("The payment window could not load. Turn off any ad blocker and reload this page.", "error");
    busy(true);
    say("Opening the payment window…");
    try {
      const c = await api("/pay/subscribe", { plan: p.code, cycle, trialDays: cycle === "monthly" ? p.trial_days : null });
      const checkout = new window.Razorpay({
        key: c.keyId,
        subscription_id: c.subscriptionId,
        name: "DR.SEARCH",
        description: `${p.name} plan, ${cycle === "annual" ? "yearly" : "monthly"}`,
        prefill: { name: c.name, email: c.email },
        theme: { color: "#073B8F" },
        handler: confirm,
        modal: { ondismiss: () => { busy(false); say("Payment window closed. If you already paid, reload this page in a minute to see your plan."); } },
      });
      say("");
      checkout.open();
    } catch (e) { busy(false); say(e.message, "error"); }
  }

  async function confirm(result) {
    $("choose").hidden = true;
    busy(false);
    say("Payment received. Confirming your plan…");
    try {
      await api("/pay/verify", {
        razorpay_payment_id: result.razorpay_payment_id,
        razorpay_subscription_id: result.razorpay_subscription_id,
        razorpay_signature: result.razorpay_signature,
      });
    } catch { /* the status check below, or the webhook, still picks the payment up */ }
    for (let i = 0; i < 10; i++) {
      try {
        await refresh();
        if (state.subscription?.status === "active") { say("Payment successful. Your plan is active.", "ok"); return; }
      } catch { if (!token) break; }
      $("choose").hidden = true;
      say("Payment received. Confirming your plan…");
      await new Promise((r) => setTimeout(r, 4000));
    }
    say("Your payment is still being confirmed. Please don't pay again. Check this page in a few minutes.");
  }

  $("login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = $("login").querySelector("button");
    button.disabled = true;
    say("Signing in…");
    try {
      const r = await api("/auth/login", { email: $("email").value.trim(), password: $("password").value });
      if (r.user.role !== "client") throw new Error("This page is for DR.SEARCH clients. Staff accounts don't have a plan.");
      token = r.token;
      sessionStorage.setItem(KEY, token);
      $("password").value = "";
      say("");
      await load();
    } catch (err) { say(err.message, "error"); }
    button.disabled = false;
  });

  $("signout").addEventListener("click", () => { signOut(); say(""); });
  $("cancel").addEventListener("click", () => { $("cancel").hidden = true; $("cancel-confirm").hidden = false; });
  $("cancel-no").addEventListener("click", () => { $("cancel").hidden = false; $("cancel-confirm").hidden = true; });
  $("cancel-yes").addEventListener("click", async () => {
    busy(true);
    try { await api("/pay/cancel", {}); await refresh(); say("Your plan is cancelled.", "ok"); }
    catch (e) { say(e.message, "error"); }
    busy(false);
  });
  document.querySelectorAll("[data-cycle]").forEach((b) => b.addEventListener("click", () => {
    cycle = b.dataset.cycle;
    document.querySelectorAll("[data-cycle]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $("plans").replaceChildren(...plans.filter(offered).map(planCard));
  }));

  async function load() {
    plans = await api("/plans");
    await refresh();
    for (let i = 0; state?.confirming && token && i < 15; i++) {
      await new Promise((r) => setTimeout(r, 8000));
      await refresh();
      if (!state.confirming) say(state.subscription?.status === "active" ? "Payment successful. Your plan is active." : "", "ok");
    }
  }
  if (token) load().catch((e) => say(e.message, "error"));
})();
