import { Router, urlencoded } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { query } from "../db.js";
import { config } from "../config.js";

/**
 * Public web pages Google Play needs: privacy policy, terms, and account / data deletion.
 * Plain HTML with no scripts, so they open in any browser and pass Play's URL checks.
 */
export const publicRouter = Router();
const UPDATED = "2 January 2027";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function contact(): string {
  return config.supportEmail
    ? `email <a href="mailto:${esc(config.supportEmail)}">${esc(config.supportEmail)}</a>`
    : `message us on WhatsApp at <a href="https://wa.me/919080886965">+91 90808 86965</a>, or use the request form on our <a href="/delete-account">account and data page</a>`;
}

function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · DR.SEARCH AI</title>
<style>
body{margin:0;font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#F4F7FC;color:#071A3D}
header{background:#073B8F;color:#fff;padding:20px}header a{color:#fff;text-decoration:none;font-weight:700}
main{max-width:760px;margin:0 auto;padding:24px 20px 48px}h1{font-size:28px;margin:8px 0}h2{font-size:20px;margin-top:28px}
a{color:#0878F9}.card{background:#fff;border-radius:16px;padding:20px;margin:16px 0;box-shadow:0 2px 10px #071A3D14}
label{display:block;font-weight:600;margin-top:12px}input,select,textarea{width:100%;box-sizing:border-box;padding:12px;border:1px solid #c9d3e6;border-radius:10px;font:inherit}
button{margin-top:16px;background:#0878F9;color:#fff;border:0;border-radius:999px;padding:12px 24px;font:inherit;font-weight:700}
.muted{color:#55617a;font-size:14px}nav a{margin-right:16px}
</style></head><body><header><a href="/privacy">DR.SEARCH AI</a></header><main>
<nav class="muted"><a href="/privacy">Privacy policy</a><a href="/terms">Terms</a><a href="/delete-account">Delete account or data</a></nav>
${body}</main></body></html>`;
}

publicRouter.get("/privacy", (_req, res) => {
  res.type("html").send(page("Privacy policy", `
<h1>Privacy policy</h1><p class="muted">Last updated ${UPDATED}</p>
<p>This policy explains how DR.SEARCH ("we"), a digital marketing service based in Tamil Nadu, India, handles information in the DR.SEARCH AI app for Android (package in.drsearch.app) and its server. The app helps businesses manage their Google Business Profile: reviews, replies, posts, services, keywords and customer review requests.</p>
<h2>Who can use the app</h2><p>Business owners sign up in the app with their Google account and a mobile number, and choose a paid plan. DR.SEARCH staff, and some clients the team sets up, sign in with an email and password. The app is for businesses and is not directed at children.</p>
<h2>Information we collect</h2><ul>
<li><b>Account details:</b> your name and email address (from Google sign-in, or entered by our team), your mobile number, and, for email sign-in, a password stored only as a secure hash. With Google sign-in we never see your Google password.</li>
<li><b>Business details you enter:</b> business name, category, phone number, address, website and similar profile information.</li>
<li><b>Google Business Profile data:</b> if you choose to connect Google, we receive access to the Business Profile locations you select, their public reviews (including reviewer display names and review text), the services, posts, categories, logo and cover photo on those profiles, and their performance numbers (how often the profile was shown, calls, direction requests and website clicks). Google access tokens are stored encrypted.</li>
<li><b>Content you create:</b> review replies, posts, keywords and service lists, including drafts.</li>
<li><b>Reports you send:</b> if you report AI-generated content, we store the content and your reason.</li>
<li><b>Plan and payment records:</b> your DR.SEARCH AI plan, and the date, amount and method of plan payments. You pay with Razorpay or Google Play, whichever you choose. Card, bank and UPI details are entered with them and never reach our server.</li>
<li><b>Notification ID:</b> if you allow notifications, we store the ID your phone uses to receive them, linked to your account, and the messages we send you. You can turn notifications off at any time in your phone's settings.</li>
<li><b>Customer review pages:</b> if you share your review link or QR code, we count how often the page is opened and used. What your customers choose or type there is sent to our AI provider only when they ask for help with wording. We do not store the text. We keep a scrambled code of each AI draft, which cannot be read back, so drafts for one business do not repeat each other.</li>
<li><b>Technical logs:</b> our hosting provider keeps short-lived server logs (such as IP address, time and request path) for security and troubleshooting.</li></ul>
<p>The app does not use advertising, does not use the Android advertising ID, does not include analytics or tracking SDKs, and does not access your location, contacts, camera, microphone or files.</p>
<h2>How we use it</h2><ul><li>To sign you in and keep your account secure.</li><li>To show and manage your Google Business Profile, and to publish replies, posts and service changes only after you or DR.SEARCH staff approve them.</li><li>To create AI drafts of replies, posts, keywords and services.</li><li>To send you notifications about our service, such as updates and offers, if you allow them.</li><li>To provide support and to meet legal obligations.</li></ul>
<h2>AI processing</h2><p>To create drafts, the relevant text (for example a review, your business details and your instructions) is sent to Anthropic, which provides the Claude AI model, as our service provider. Anthropic processes it to return the draft and does not use it to train its models under its commercial terms. AI drafts are always shown for review before anything is published to Google.</p>
<h2>Who we share information with</h2><ul><li><b>Google</b>, when you connect your Business Profile and when an approved reply, post or service change is published.</li><li><b>Service providers</b> that run the service for us: Render (app hosting), Neon (database hosting) Anthropic (AI drafts), Razorpay and Google Play (plan payments, which receive your name, email, mobile number and payment details), and Expo and Google Firebase Cloud Messaging (notifications, which receive your phone's notification ID and the message). They may only use the data to provide their service to us.</li><li><b>Authorities</b>, if the law requires it.</li></ul><p>We do not sell personal information.</p>
<h2>Security</h2><p>All data is sent over encrypted HTTPS connections. Google tokens are encrypted at rest, and access inside the app is limited by role (client, employee or admin).</p>
<h2>How long we keep it</h2><p>We keep account and business data while the account is active. When you sign out, that phone's notification ID is removed. When an account is deleted, its data is removed from our live database straight away, and from backups within 30 days. Server logs are kept for up to 30 days. Audit records of account deletion (without your content) may be kept to show the request was completed.</p>
<h2>Your choices</h2><ul><li>Disconnect Google at any time in the app under <b>Profile → Google connection</b>. You can also remove access in your Google Account settings.</li><li>Delete your account in the app under <b>Profile → Delete account</b>, or on the web at <a href="/delete-account">our account and data page</a>.</li><li>Ask for a copy, correction or deletion of your data by contacting us.</li></ul>
<h2>Google API data</h2><p>Our use of information received from Google APIs follows the Google API Services User Data Policy, including its Limited Use requirements. We use Google Business Profile data only to provide the features you see in the app.</p>
<h2>Changes</h2><p>We will update this page when our practices change and show the new date at the top.</p>
<h2>Contact</h2><p>For privacy questions, ${contact()}.</p>`));
});

publicRouter.get("/terms", (_req, res) => {
  res.type("html").send(page("Terms of use", `
<h1>Terms of use</h1><p class="muted">Last updated ${UPDATED}</p>
<p>These terms apply to the DR.SEARCH AI app and its server, provided by DR.SEARCH, Tamil Nadu, India.</p>
<h2>Accounts</h2><p>Business owners sign up with their Google account and a mobile number. DR.SEARCH staff, and clients the team sets up, sign in with an email and password; keep it private. You are responsible for activity on your account.</p>
<h2>Your Google Business Profile</h2><p>You must own or be authorised to manage any Business Profile you connect. Replies, posts and service changes are published to Google only after approval in the app. You remain responsible for what is published on your profile, and you must follow Google's policies, including its rules on reviews and fake engagement.</p>
<h2>AI drafts</h2><p>AI drafts can be wrong or unsuitable. Read every draft before approving it. You can report a draft from the app.</p>
<h2>Plans and payment</h2><p>The price is shown before you pay. Plans paid through Razorpay renew automatically each month until cancelled. If you start with a trial, you pay the trial price for the number of days shown before you pay. When the trial ends, the normal monthly price shown there is taken automatically, and then every month until you cancel. Cancel before the trial ends to avoid that payment. You can cancel in the app under <b>Profile → Your plan</b>. Each plan covers one Google Business Profile. Every further profile needs its own plan. The trial is for new clients, once per client, on their first business. After you cancel, a paid plan stays active until the end of the period already paid for, and no further payments are taken.</p>
<h2>Acceptable use</h2><p>Do not misuse the app, try to access other businesses' data, or use it to post unlawful, misleading or offensive content.</p>
<h2>Ending your account</h2><p>You can delete your account at any time (see <a href="/delete-account">account and data deletion</a>). We may suspend accounts that break these terms.</p>
<h2>Liability</h2><p>The app is provided as is. To the extent the law allows, DR.SEARCH is not liable for indirect losses or for actions taken by Google on your profile.</p>
<h2>Law</h2><p>These terms are governed by the laws of India.</p>
<h2>Contact</h2><p>For questions, ${contact()}.</p>`));
});

const deletePage = (msg = "") => page("Delete your account or data", `
<h1>Delete your DR.SEARCH AI account or data</h1><p class="muted">DR.SEARCH AI · Updated ${UPDATED}</p>
${msg}
<div class="card"><h2 style="margin-top:0">Fastest: delete in the app</h2><ol><li>Open the DR.SEARCH AI app and sign in.</li><li>Go to <b>Profile</b> (staff: <b>Account</b>) → <b>Delete account</b>.</li><li>Type DELETE (Google sign-in) or your password (email sign-in) and confirm. A running plan's autopay is stopped first.</li></ol>
<p>Your account is deleted straight away. For a business client, this also deletes the business workspace: the Google connection and its encrypted tokens, synced locations and reviews, replies, posts, keywords and services. Nothing already published on Google is removed from Google; you can manage that on your Google Business Profile.</p></div>
<div class="card"><h2 style="margin-top:0">Can't use the app? Ask us here</h2>
<p>Use the email address of your DR.SEARCH AI account. We check the request and complete it within 30 days.</p>
<form method="post" action="/delete-account"><label for="email">Account email</label><input id="email" name="email" type="email" required maxlength="200">
<label for="scope">What should we delete?</label><select id="scope" name="scope"><option value="account">My whole account and all its data</option><option value="data">Only some data, and keep my account</option></select>
<label for="details">Details (optional, for example which data)</label><textarea id="details" name="details" rows="3" maxlength="1000"></textarea>
<button type="submit">Send request</button></form></div>
<h2>Deleting only some data</h2><p>Without deleting your account you can: disconnect Google in <b>Profile → Google connection</b> (this deletes the stored Google tokens), delete draft posts in <b>Posts</b>, and remove keywords or services in <b>Services</b>. For anything else, send the form above and choose "Only some data".</p>
<h2>What we keep</h2><p>Deleted data leaves our live database straight away and our backups within 30 days. We keep a short audit entry that an account was deleted (without its content), and server logs for up to 30 days, for security.</p>
<p>Questions: ${contact()}.</p>`);

publicRouter.get("/delete-account", (_req, res) => { res.type("html").send(deletePage()); });

publicRouter.post("/delete-account", rateLimit({ windowMs: 60 * 60_000, limit: 10 }), urlencoded({ extended: false, limit: "10kb" }), async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email().max(200), scope: z.enum(["account", "data"]), details: z.string().max(1000).optional() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).type("html").send(deletePage(`<div class="card" style="border:2px solid #FF7900">Please enter a valid email address.</div>`));
    return;
  }
  const { email, scope, details } = parsed.data;
  await query("INSERT INTO account_deletion_requests(email, scope, details) VALUES ($1,$2,$3)", [email, scope, details || null]);
  res.type("html").send(deletePage(`<div class="card" style="border:2px solid #16A36A"><b>Request received.</b> If this email belongs to a DR.SEARCH AI account, we will complete the request within 30 days.</div>`));
});
