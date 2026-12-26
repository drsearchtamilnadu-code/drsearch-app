# DR.SEARCH: Google Play Console answer sheet

Release 1.0.0 (version code 2) · package `in.drsearch.app` · prepared 26 December 2026.
Built from commit `15913d8` of `drsearch-app` (Expo SDK 58, React Native 0.88, target API 36, min API 24).
The status column says **Proposed** until you tell me you've saved it in Console.

---

## 0. Things only you can do first (owner checklist)

| # | What | Why |
|---|---|---|
| 1 | **Choose a public support email** and add it on Render as the env var `SUPPORT_EMAIL` (Render → drsearch-app → Environment → Add → Save, it redeploys). | Shown on the privacy, terms and deletion pages, and needed in Store settings. The pages work without it, but Google wants a contact. |
| 2 | **Create the reviewer account on the live server**: open the app, sign in as admin, go to Clients → add client. Use a business name like "Play Review Demo", email `playreview@` + your domain (or any inbox you own) and a strong password. | Google's reviewers must be able to sign in. Keep the password private; you type it only into Console's App access fields. |
| 3 | **Decide trader status** (Section 7). | It's a legal statement about your business. |
| 4 | **Google OAuth app verification** for the `business.manage` scope (Google Cloud Console → OAuth consent screen). Use the privacy URL below. | Separate from Play. Until it's approved the app stays in sample data mode, which is fine for the first Play review. |

---

## 1. Create app

Play Console → **All apps** → check there's no draft already → **Create app**.

| Field | Value |
|---|---|
| App name | `DR.SEARCH Business Profile` (26 of 30 characters) |
| Default language | English (United States) – en-US |
| App or game | App |
| Free or paid | Free |
| Package name | `in.drsearch.app`. It comes from the uploaded bundle and **can't be changed later**. |
| Declarations | Tick Developer Program Policies and US export laws, after reading them. |

## 2. Store settings

Grow users → Store presence → **Store settings**.

| Field | Value |
|---|---|
| App category | **Business** |
| Tags | Pick up to 5 from the picker that match, for example "Business", "Marketing", "Productivity" (use the exact labels shown). |
| Email | Your public support email (owner item 1) |
| Phone | Optional, international format, e.g. `+91 …` |
| Website | Leave empty unless you have a DR.SEARCH website |
| External marketing | Your preference (on is fine) |

## 3. Main store listing

Grow users → Store presence → **Main store listing**.

**App name:** `DR.SEARCH Business Profile`

**Short description** (77 of 80):
```
Manage your Google Business Profile: reviews, AI replies, posts and services.
```

**Full description** (about 1,450 of 4,000):
```
DR.SEARCH Business Profile helps local businesses that work with DR.SEARCH look after their Google Business Profile from their phone.

REVIEWS AND AI REPLIES
• See new reviews from all your locations in one list.
• Get a polite, personal reply drafted by AI in seconds.
• Every reply is checked and approved before it is posted to Google.
• Negative reviews are flagged so you can respond first.

POSTS
• Tell the AI what's happening in a few words and get a ready-to-edit post.
• Share updates, offers and events, and schedule them for later.

SERVICES AND KEYWORDS
• Get suggestions for the services your customers search for.
• Keep your services list on Google accurate and complete.

FOR THE DR.SEARCH TEAM
• Staff and admins manage all client businesses, approve replies and track progress.

PRIVATE AND SAFE
• You choose which Google locations to connect, and you can disconnect at any time.
• No ads and no tracking.
• Delete your account from the app whenever you want.

Accounts are created by DR.SEARCH for its clients. You can try the app with sample data using the demo buttons on the sign-in screen.

Google and Google Business Profile are trademarks of Google LLC. This app is not made or endorsed by Google.
```

**Graphics** (all in `docs/play-store/`, already checked for size and format):

| Slot | File | Check |
|---|---|---|
| App icon | `icon-512.png` | 512 × 512, 32-bit PNG with alpha |
| Feature graphic | `feature-graphic-1024x500.png` | 1024 × 500, 24-bit RGB |
| Phone screenshots (in this order) | `phone-screenshots/1-home.png`, `2-reviews.png`, `3-ai-reply.png`, `4-ai-post.png`, `5-services.png`, `6-admin.png`, `7-sign-in.png` | 1080 × 1920 (9:16), 24-bit RGB |
| Tablet screenshots | Skip. Only phone is required. | |

The screenshots are captures of the real app screens running with the built-in sample data. Each one shows a "Sample data" notice, so they don't claim to be real Google data.

**AI asset declaration** (if Console asks): the screenshots are ordinary captures of the app. The feature graphic was put together from the app logo and a real screenshot. The listing text was written with an AI assistant (Claude) and reviewed by you, so tick the text label if Console offers one.

**Store listing translations:** optional. Skip them for the first release.

## 4. App content (Policy → App content)

### Privacy policy
`https://drsearch-app.onrender.com/privacy`

### App access
**All or some functionality is restricted** → **Add instructions**:

| Field | Value |
|---|---|
| Name | `Business owner (client)` |
| Username | the reviewer email from owner item 2 |
| Password | the reviewer password from owner item 2 |
| Any other information | paste the text below |

```
Sign in with the email and password above (Business owner role). Google Business Profile access is not approved yet, so the app shows clearly labelled sample data. No real Google account is needed.
Main areas: Home, Reviews (AI reply drafts), Posts (New post > Write with AI), Services, Profile > Privacy policy / Delete account.
Staff and admin roles can be viewed without credentials: on the sign-in screen scroll to "Or explore the demo" and tap "Employee" or "Admin".
```
Tick "Allow Android to use these credentials…" only if you want to. Check the full-access statement once you've signed in with the reviewer account on the Play build yourself.

### Ads
**No, my app does not contain ads.** (No ad SDKs in the bundle.)

### Advertising ID
**No.** From the version with notifications, the manifest has `INTERNET`, `POST_NOTIFICATIONS`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED` and what Firebase messaging adds. None needs a declaration form. There's no `AD_ID` permission and no ads or analytics SDK.

### Content rating
Start questionnaire → Email: your support email → Category: **All Other App Types** (use the exact label in your list).

| Section | Question (as Console words it, roughly) | Answer | Evidence |
|---|---|---|---|
| Downloaded app | Violence, fear, sexuality, language, controlled substances, crude humour, gambling | No to each | Business tool, no such content |
| User content sharing | Can users share content with or interact with other users in the app? | **No** | Users only see their own business. Replies and posts go to their own Google profile, not to other app users. |
| Online content | Does the app show online content that isn't in the download? | **Yes** | Reviews, dashboard and AI drafts come from the server. Follow-ups: the content is business data and Google reviews, not unrated media. |
| Age-restricted products | Promotes or sells alcohol, tobacco, weapons, gambling and so on? | No | |
| Miscellaneous | Shares the user's current physical location with other users? | No | No location permission |
| Miscellaneous | Lets users buy digital goods? | No | No payments in the app |
| Miscellaneous | Is the app primarily a news or educational product? | No | Business management tool |
| Miscellaneous | Web browsing / search engine? | No | |

→ Next → Summary → **Save** → **Submit**. Expected rating: Everyone / PEGI 3 / IARC 3+.

### Target audience and content
Age groups: **18 and over** only. Not designed for children. Choose "No" for unintentional appeal to children.

### News app
No.

### COVID-19 contact tracing / status
My app is not a publicly available COVID-19 contact tracing or status app.

### Data safety
See section 5.

### Government apps
No.

### Financial features
Tick **My app doesn't provide any financial features** on its own → Next → leave Documentation empty → **Save**. (The plan screen only shows the current plan, with no prices or payments.)

### Health
Tick **My app does not have any health features** → Save. (A dental clinic can be a client, but the app handles reviews and posts, not health data.)

## 5. Data safety

**Step 1 – Overview:** Next.

**Step 2 – Data collection and security**

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data encrypted in transit? | **Yes** (HTTPS only, to `drsearch-app.onrender.com`) |
| Which account creation methods does your app support? | **Username and password** (accounts are created by DR.SEARCH staff in the app) |
| Delete account URL | `https://drsearch-app.onrender.com/delete-account` |
| Do you provide a way for users to request that some or all of their data is deleted, without deleting their account? | **Yes**. Same page, "Only some data" option. You can also give `https://drsearch-app.onrender.com/delete-account` as the data deletion URL. |
| Independent security review / UPI badge | No |

**Step 3 – Data types: tick exactly these**

| Category | Tick | Why |
|---|---|---|
| Personal info | **Name**, **Email address**, **Phone number**, **Address** | Account name and email. Business phone and address in Business information. |
| App activity | **Other user-generated content** | Review replies, posts, keywords and services you write or approve |
| Device or other IDs | **Device or other IDs** | The phone's notification ID, saved only if the user allows notifications (from the version with notifications) |

Leave every other category empty: Location, Financial info, Health and fitness, Messages, Photos and videos, Audio, Files and docs, Calendar, Contacts, Web browsing, App info and performance.

**Step 4 – Data usage and handling** (the same answers for every ticked type)

| Type | Collected | Shared | Processed ephemerally | Required or optional | Purposes |
|---|---|---|---|---|---|
| Name, Email address | Yes | No | No | Required | App functionality, Account management |
| Phone number, Address | Yes | No | No | Optional | App functionality |
| Other user-generated content | Yes | No | No | Required | App functionality |
| Device or other IDs | Yes | No | No | Optional | App functionality, Developer communications, Advertising or marketing (offers are sent as notifications) |

Why "Shared: No": publishing a reply or post to Google happens because the user approves it (a user-initiated transfer), and Anthropic (AI drafts), Render, Neon, Expo and Google Firebase (notifications) act only as service providers. Google's form doesn't count either of these as sharing.

**Step 5 – Preview:** check that it shows 4 Personal info types, 1 App activity type and 1 Device or other IDs type, "Data is encrypted in transit" and "You can request that data be deleted". Then **Save**.

## 6. Testing and release

DR.SEARCH publishes from an **organisation** developer account, so the "12 testers for 14 days" closed-test rule (personal accounts only) does not apply. You can release straight to Production. A short **Internal testing** release first is still recommended, so you can install the Play-signed build and check Google sign-in and payments before the public sees it.

1. Optional check: Test and release → Testing → **Internal testing** → Testers: add your own Gmail addresses → release the `.aab` there and install it from the opt-in link. Then copy the **App signing key certificate SHA-1** (Protected with Play → Play Store protection → Manage Play app signing) and send it to Claude, so Google sign-in also works for Play installs.
2. Test and release → **Production** → **Create new release** → upload the `.aab` (link in the chat) → Release name `1.0.0 (2)`.
3. Release notes:
```
<en-US>
First release of DR.SEARCH Business Profile.
• Review list with AI reply drafts you approve
• AI post writer with scheduling
• Services and keyword suggestions
• Privacy policy and in-app account deletion
</en-US>
```
4. Countries: **India** (add more later if you serve clients elsewhere).
5. **Save** → **Review release** → fix anything flagged → **Start rollout**.
6. After the testing period: Production → **Create new release** → **Add from library** → pick version code 2 → same notes → Countries: India → Save → Send for review in **Publishing overview**.

**Play App Signing:** accept Google-managed signing when asked. Your EAS keystore becomes the upload key.

## 7. App-level trader status (if shown)

DR.SEARCH offers the app as part of a paid business service, so it's a **trader**. Your developer account's trader details (name, address, phone, email) will be shown in the EU. If you only distribute in India this matters less, but Console may still ask. Terms URL if asked: `https://drsearch-app.onrender.com/terms`.

---

## Evidence log

| Date | Check | Result |
|---|---|---|
| 26 Dec 2026 | Merged manifest (expo prebuild) | Only `INTERNET`. Storage, overlay and vibrate permissions are removed with `tools:node="remove"`. |
| 26 Dec 2026 | Target / min SDK | 36 / 24 (React Native 0.88 defaults). Meets Play's API 36 rule for new apps since 31 Aug 2026. |
| 26 Dec 2026 | Server tests | 40/40 pass, including the new policy pages, web deletion form, AI reports and account deletion |
| 26 Dec 2026 | App type check and preview run | No errors. Delete account, plan screen and Report AI content checked at phone size. |
| 26 Dec 2026 | Production AAB | EAS build `2e722a7a…` finished: version code 2, signed with the same EAS keystore as the earlier APKs. Download: https://expo.dev/artifacts/eas/kLFCC8OZSKg_t1q_RZ4E29sgnID_e7tiZvufnh1pNbw.aab |
| 26 Dec 2026 | Live pages on Render | /privacy loads with the new policy (last updated 26 Dec 2026) |
| Pending | Signed AAB installed through a Play test track | To do once the closed track is live |
