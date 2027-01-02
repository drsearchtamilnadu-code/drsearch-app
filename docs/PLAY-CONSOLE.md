# DR.SEARCH AI: Google Play Console answer sheet

Release 1.0.0 · package `in.drsearch.app` · updated 2 January 2027 for the launch build (version code and commit are in the evidence log).
Expo SDK 58, React Native 0.88, target API 36, min API 24. Developer account type: **organisation**.
The status column says **Proposed** until you tell me you've saved it in Console.

---

## 0. Things only you can do (owner checklist, in order)

| # | What | Why |
|---|---|---|
| 1 | **Buy Claude credit**: console.anthropic.com → Settings → Billing → Buy credits. | AI posts, replies, services and customer review help fail with "no credit left" until you do. Reviewers will try "Write with AI". |
| 2 | **Enable the two Google APIs** the Home dashboard uses: in Google Cloud project 1043352127809 → APIs & Services → Library, enable **Business Profile Performance API** and **Places API (New)**. Then add `GOOGLE_MAPS_API_KEY` on Render (drsearch-app → Environment). | Without them the dashboard cards say "Not available yet". That isn't a blocker, but it looks unfinished to reviewers. |
| 3 | **Create the Google Play subscription**: Monetize → Products → Subscriptions → product ID `drsearch_plan_999` → base plan monthly ₹999, auto-renewing → **add no offer** → Activate. | The app offers Google Play next to Razorpay. Without the product, only Razorpay shows. The app says the ₹5 trial is with Razorpay only, so a Play offer would contradict it. (The app would use the first offer it finds.) |
| 4 | **Enrol in user choice billing (India)**: Play Console → Manage account → Play apps settings → Monetization settings → **Alternative billing** → enrol the app, accept the terms, set up the payment profile. Then **report every Razorpay payment to Google**, renewals included. The app doesn't use Google's reporting API yet, so report manually once a month, by the 5th working day. | Required because the app sells its own digital subscription through Razorpay next to Google Play. Without enrolment and reporting, rejection under the Payments policy is likely. Google charges a service fee 4 points lower on Razorpay payments. |
| 5 | **Create the reviewer account**: in the app, use the team login (admin) → Clients → add client, for example "Play Review Demo", with an email you own and a strong password. Staff-added clients don't have to pay. Then sign in as that client once and **connect a real Google Business Profile you manage** (for example DR.SEARCH's own). | Google's reviewers can't connect their own business, so the account must already show real reviews. Keep the password private; type it only into App access. |
| 6 | **Send Claude the Play app-signing SHA-1** after the first upload: Protected with Play → Play Store protection → Manage Play app signing → App signing key certificate → SHA-1. | Google sign-in only works for Play-installed copies once that SHA-1 has its own Android OAuth client. Without it, "Sign in with Google" fails for everyone who installs from Play. |
| 7 | **Google OAuth consent screen**: Google Cloud → Google Auth Platform → Branding / Audience → check the status and submit verification for the `business.manage` scope if Google asks. | Separate from Play. Until verified, Google shows an "unverified app" warning during Connect, and there's a 100-user cap. |
| 8 | **Support email**: add `SUPPORT_EMAIL` on Render. | The public pages show WhatsApp +91 90808 86965 until then, which is acceptable. An email is still better for Store settings. |
| 9 | **Decide trader status** (section 7). | It's a legal statement about your business. |

---

## 1. Create app

Play Console → **All apps** → check there's no draft already → **Create app**.

| Field | Value |
|---|---|
| App name | `DR.SEARCH AI Business Profile` (29 of 30 characters) |
| Default language | English (United States) – en-US |
| App or game | App |
| Free or paid | **Free** (the plan is a subscription inside the app) |
| Package name | `in.drsearch.app`. It comes from the uploaded bundle and **can't be changed later**. |
| Declarations | Tick Developer Program Policies and US export laws, after reading them. |

## 2. Store settings

Grow users → Store presence → **Store settings**.

| Field | Value |
|---|---|
| App category | **Business** |
| Tags | Up to 5 that match in the picker, for example "Business", "Marketing", "Productivity" (use the exact labels shown) |
| Email | Your public support email (owner item 8) |
| Phone | `+91 90808 86965` |
| Website | `https://drsearch.in` if it's live and yours, otherwise leave empty |
| External marketing | Your preference (on is fine) |

## 3. Main store listing

Grow users → Store presence → **Main store listing**.

**App name:** `DR.SEARCH AI Business Profile`

**Short description** (79 of 80):
```
Google reviews, AI replies, posts and a review QR code for your local business.
```

**Full description** (about 1,550 of 4,000):
```
DR.SEARCH AI helps local businesses in India look after their Google Business Profile from their phone.

GET STARTED IN MINUTES
• Sign in with Google and add your mobile number.
• Start with a 3-day trial for ₹5 with Razorpay. After 3 days, ₹999 a month is taken automatically until you cancel. One plan covers one Business Profile. Cancel any time in the app.
• Connect your Google Business Profile and choose the business you want to manage.

REVIEWS AND AI REPLIES
• See new reviews from your locations in one list, with the time each was written.
• Get a polite, personal reply drafted by AI in seconds.
• Nothing is posted to Google until you approve it.
• Low ratings are flagged so you can respond first.

GET MORE REVIEWS
• Share your own review link or print a QR poster for your counter.
• Customers pick what they liked, and AI helps them put it into their own words in English, Tamil or Tanglish. They always post the review themselves on Google.

POSTS, SERVICES AND KEYWORDS
• Tell the AI what's happening in a few words and get a ready-to-edit post.
• Share updates, offers and events, and schedule them for later.
• Get suggestions for the services and keywords your customers search for.

YOUR DASHBOARD
• Rating, reviews and replies at a glance for each business.

PRIVATE AND SAFE
• You choose which Google locations to connect, and you can disconnect at any time.
• No ads and no tracking.
• Delete your account from the app whenever you want.

Questions? Chat with the DR.SEARCH AI team on WhatsApp from inside the app.

Google and Google Business Profile are trademarks of Google LLC. This app is not made or endorsed by Google.
```

**Graphics** (in the `play-store` folder, checked for size and format):

| Slot | File | Check |
|---|---|---|
| App icon | `icon-512.png` | 512 × 512, 32-bit PNG with alpha, new DR.SEARCH AI mascot |
| Feature graphic | `feature-graphic-1024x500.png` | 1024 × 500, 24-bit RGB, new icon |
| Phone screenshots (in this order) | `phone-screenshots/` (see the evidence log for the set that matches the launch build) | 1080 × 1920 (9:16), 24-bit RGB |
| Tablet screenshots | Skip. Only phone is required. | |

The screenshots are captures of the real app screens (version 10) running with the built-in sample data. Most of them show a "Sample data" notice. In order: `1-home-dashboard`, `2-reviews`, `3-ai-post`, `4-services`, `5-choose-business`, `6-plan`, `7-sign-in`.

**AI asset declaration** (if Console asks): the screenshots are ordinary captures of the app. The icon and feature graphic are built from your mascot artwork; if that artwork was made with an AI image tool, tick the AI label for graphics. The listing text was drafted with an AI assistant (Claude) and reviewed by you, so tick the text label if Console offers one.

**Store listing translations:** optional. Skip them for the first release.

## 4. App content (Policy → App content)

### Privacy policy
`https://drsearch-app.onrender.com/privacy`

### App access
**All or some functionality is restricted** → **Add instructions**:

| Field | Value |
|---|---|
| Name | `Business owner (client)` |
| Username | the reviewer email from owner item 5 |
| Password | the reviewer password from owner item 5 |
| Any other information | paste the text below |

```
On the sign-in screen tap "DR.SEARCH AI team login" (small link under the Google button) and sign in with the email and password above. This business owner account is already paid for and connected to a real Google Business Profile, so no payment or Google account is needed.
Main areas: Home (dashboard), Reviews (AI reply drafts; nothing is posted without approval), Posts > New post > Write with AI, Services, Get reviews (QR poster and review link), Profile > Your plan / Privacy policy / Delete account.
New customers sign in with Google, add a mobile number and choose Razorpay (₹5 for a 3-day trial, then ₹999 a month) or Google Play (₹999 a month). Each further business needs its own plan.
```
Check the full-access statement only after you've signed in with the reviewer account on the Play build yourself.

### Ads
**No, my app does not contain ads.** (No ad SDKs in the bundle.)

### Advertising ID
**No.** The manifest has `INTERNET`, `POST_NOTIFICATIONS`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`, the Google Play billing permission and what Firebase messaging adds. There's no `AD_ID` permission and no ads or analytics SDK.

### Content rating
Start questionnaire → Email: your support email → Category: **All Other App Types** (use the exact label in your list).

| Section | Question (as Console words it, roughly) | Answer | Evidence |
|---|---|---|---|
| Downloaded app | Violence, fear, sexuality, language, controlled substances, crude humour, gambling | No to each | Business tool, no such content |
| User content sharing | Can users share content with or interact with other users in the app? | **No** | Each business sees only its own data. Replies and posts go to its own Google profile, not to other app users. |
| Online content | Does the app show online content that isn't in the download? | **Yes** | Reviews, dashboard and AI drafts come from the server. The content is business data and Google reviews. |
| Age-restricted products | Promotes or sells alcohol, tobacco, weapons, gambling and so on? | No | |
| Miscellaneous | Shares the user's current physical location with other users? | No | No location permission |
| Miscellaneous | Lets users purchase digital goods? | **Yes** | The monthly plan is a digital subscription (Razorpay or Google Play). |
| Miscellaneous | Is the app primarily a news or educational product? | No | Business management tool |
| Miscellaneous | Web browsing or search engine? | No | |

→ Next → Summary → **Save** → **Submit**. Expected rating: Everyone / PEGI 3 / IARC 3+ (digital purchases are shown as an interactive element).

### Target audience and content
Age groups: **18 and over** only. Not designed for children. Choose "No" for unintentional appeal to children.

### News app
No.

### Government apps
No.

### Financial features
Tick **My app doesn't provide any financial features** on its own → Next → leave Documentation empty → **Save**. (Paying for the app's own plan isn't a financial feature. There's no banking, lending, trading, wallet or money transfer.)

### Health
Tick **My app does not have any health features** → Save. (A clinic can be a client, but the app handles reviews and posts, not health data.)

### Data safety
See section 5.

## 5. Data safety

**Step 1 – Overview:** Next.

**Step 2 – Data collection and security**

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data encrypted in transit? | **Yes** (HTTPS only) |
| Which account creation methods does your app support? | **OAuth** (Sign in with Google) and **Username and password** (accounts the team creates) |
| Delete account URL | `https://drsearch-app.onrender.com/delete-account` |
| Do you provide a way for users to request that some or all of their data is deleted, without deleting their account? | **Yes**. Same page, "Only some data" option. |
| Independent security review / UPI badge | No |

**Step 3 – Data types: tick exactly these**

| Category | Tick | Why |
|---|---|---|
| Personal info | **Name**, **Email address**, **Phone number**, **Address** | Name and email from Google sign-in, the mobile number asked after sign-in, business address in Business information |
| Financial info | **User payment info**, **Purchase history** | Razorpay's checkout runs inside the app (card, UPI, netbanking). The server keeps plan payments and their dates. |
| App activity | **Other user-generated content** | Review replies, posts, keywords and services you write or approve |
| Device or other IDs | **Device or other IDs** | The phone's notification ID, if notifications are allowed, and the device details Razorpay's checkout uses against fraud |

Leave every other category empty: Location, Health and fitness, Messages, Photos and videos, Audio, Files and docs, Calendar, Contacts, Web browsing, App info and performance.

**Step 4 – Data usage and handling**

| Type | Collected | Shared | Processed ephemerally | Required or optional | Purposes |
|---|---|---|---|---|---|
| Name, Email address | Yes | No | No | Required | App functionality, Account management |
| Phone number | Yes | No | No | Required | App functionality, Account management |
| Address | Yes | No | No | Optional | App functionality |
| User payment info | Yes | No | Yes | Required (to pay) | App functionality, Fraud prevention, security and compliance |
| Purchase history | Yes | No | No | Required | App functionality, Account management |
| Other user-generated content | Yes | No | No | Required | App functionality |
| Device or other IDs | Yes | No | No | Optional | App functionality, Developer communications, Fraud prevention, security and compliance |

Why "Shared: No": publishing a reply or post to Google happens because the user approves it (a user-initiated transfer). Anthropic (AI drafts), Razorpay and Google Play (payments), Render and Neon (hosting), and Expo and Firebase (notifications) act only as service providers. Google's form doesn't count either of these as sharing.

**Step 5 – Preview:** check that it shows 4 Personal info types, 2 Financial info types, 1 App activity type and 1 Device or other IDs type, "Data is encrypted in transit" and "You can request that data be deleted". Then **Save**.

## 6. Testing and release

DR.SEARCH publishes from an **organisation** developer account, so the "12 testers for 14 days" closed-test rule (personal accounts only) doesn't apply. You can release straight to Production. Do a short **Internal testing** release first anyway, because Google sign-in needs the Play signing SHA-1 (owner item 6).

1. Test and release → Testing → **Internal testing** → Testers: create a list with your own Gmail addresses → **Create new release** → upload the `.aab` from the chat → release name `1.0.0 (<version code>)` → notes below → **Save** → **Review release** → **Start rollout**.
2. Copy the opt-in link, accept it on your phone and install from Play. Send Claude the **App signing key certificate SHA-1** (owner item 6). Wait for Claude to say Google sign-in is fixed, then test: Google sign-in → mobile → plan (both Razorpay and Google Play choices) → Connect your business → Home.
3. Test and release → **Production** → **Create new release** → **Add from library** → pick the same version code → same notes → Countries: **India** → **Save** → **Publishing overview** → **Send changes for review**.

Release notes:
```
<en-US>
First release of DR.SEARCH AI.
• Sign in with Google and start with a 3-day trial for ₹5 (Razorpay), then ₹999 a month
• Review list with AI reply drafts you approve
• Get reviews: QR poster and review link with AI writing help
• AI post writer with scheduling, services and keyword suggestions
• Home dashboard for each business, and one plan per business
</en-US>
```

**Play App Signing:** accept Google-managed signing when asked. Your EAS keystore becomes the upload key.

## 7. App-level trader status (if shown)

DR.SEARCH sells the app's plan as a paid business service, so it's a **trader**. Your developer account's trader details (name, address, phone, email) are shown in the EU. If you only distribute in India this matters less, but Console may still ask. Terms URL if asked: `https://drsearch-app.onrender.com/terms`.

---

## Evidence log

| Date | Check | Result |
|---|---|---|
| 26 Dec 2026 | Merged manifest (expo prebuild) | `tools:node="remove"` strips storage, overlay and other unneeded permissions |
| 26 Dec 2026 | Target / min SDK | 36 / 24. Meets Play's API 36 rule for new apps since 31 Aug 2026. |
| 1 Jan 2027 | Live server | `GBP_MODE=live`, real Google OAuth client for drsearch-app, Razorpay live keys report OK |
| 1 Jan 2027 | AI | Claude key and model accepted (`/health/ai`). Calls failed with "credit balance is too low" (owner item 1). |
| 2 Jan 2027 | Public pages | /privacy, /terms, /delete-account updated for DR.SEARCH AI, Google sign-in, mobile number, Razorpay and Google Play, profile photos and statistics, and delete-by-typing-DELETE |
| 2 Jan 2027 | Launch build | Version code 10 from main 68bb908 (PR 23: per-business plans, review times, business logo, Home dashboard) |
| 2 Jan 2027 | Screenshots | 7 new captures of the version 10 screens, 1080 × 1920 RGB |
| 2 Jan 2027 | Version 11 (version code 13) | Main aa21871: ₹5 3-day trial (PR 19), verified Google profiles only (PR 25), Report AI content on keywords and service ideas (PR 26), Manage or cancel on Google Play (PR 27) |
| 2 Jan 2027 | Screenshots | Refreshed from the version 11 code (plan screen shows the 3-day trial) |
| 2 Jan 2027 | Policy check | AI report: review replies, posts, keywords, service ideas. Subscriptions: price, trial length, automatic charge and how to cancel are shown before paying, with cancel in the app. Payments: no Google reporting API in the app yet (owner item 4). |
| Pending | Play-signed install | After the internal testing release and the Play SHA-1 OAuth client |
