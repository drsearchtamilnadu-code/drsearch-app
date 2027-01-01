import { createApp } from "./app.js";
import { config } from "./config.js";
import { migrate } from "./migrate.js";
import { guardDatabase } from "./dbGuard.js";
import { bootstrapAdmin } from "./bootstrap.js";
import { runDuePosts } from "./services/content.js";
import { syncDueReviews } from "./services/reviews.js";
import { reconcileSubscriptions } from "./services/billing.js";
import { checkReceipts, expoPushApi } from "./services/push.js";
import { paymentsEnabled } from "./services/razorpay.js";

try { await guardDatabase(); } catch (e) { console.error(String((e as Error).message)); process.exit(1); }
await migrate();
await bootstrapAdmin();
createApp().listen(config.port, () => console.log(`DR.SEARCH API on :${config.port} (Google mode: ${config.gbpMode})`));

// Post scheduler: once a minute, publish posts whose scheduled time has come.
let running = false;
setInterval(async () => {
  if (running) return;
  running = true;
  try { const r = await runDuePosts(); if (r.published || r.failed) console.log("scheduled posts", r); }
  catch (e) { console.error("post scheduler", e); }
  finally { running = false; }
}, 60_000);

// Once an hour, re-read subscriptions that a missed Razorpay webhook could have left out of date.
// It also runs at start, because the free server sleeps between visits.
const reconcile = () => { if (paymentsEnabled()) reconcileSubscriptions().catch((e) => console.error("subscription reconcile", e)); };
reconcile();
setInterval(reconcile, 3_600_000);

// Every 5 minutes (and at start, as the free server sleeps), read whether sent notifications reached Google.
const receipts = () => checkReceipts(expoPushApi).catch((e) => console.error("push receipts", e));
receipts();
setInterval(receipts, 300_000);

// Review check: at start (the free server sleeps, so this catches up after a wake) and every 5 minutes,
// read new Google reviews for locations last checked over 3 hours ago. It never replies to them.
if (config.gbpMode === "live") {
  let checking = false;
  const checkReviews = async () => {
    if (checking) return;
    checking = true;
    try { const r = await syncDueReviews(); if (r.checked) console.log("review check", r); }
    catch (e) { console.error("review check", e); }
    finally { checking = false; }
  };
  checkReviews();
  setInterval(checkReviews, 300_000);
}
