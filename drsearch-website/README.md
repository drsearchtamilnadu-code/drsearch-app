# DR.SEARCH website

Plain HTML and CSS. No build step. `index.html` is at the top level.

## Where it is live

Vercel project `drsearch-website` (team drsearch): https://drsearch-website.vercel.app. `vercel.json` holds its redirects.

To move `drsearch.in` to it, add the domain in the Vercel project, then change the DNS records it asks for. Leave MX and TXT records as they are, because they run your email. Save anything you need from the old site first.

## Changing details

- Address and phone: in the footer of every page, `contact.html`, `privacy.html`, and the `application/ld+json` block in `index.html` and `contact.html`.
- When the app is released: change "Coming soon for Android" and the "Tell me when it's ready" buttons in `index.html` and `app.html`, the app question in `index.html`, and "Our app is not released yet" in `privacy.html`.

## Old links

`vercel.json` (and `_redirects`, if you host on Cloudflare Pages) sends the old drsearch.in service, industry, audit and privacy addresses to the matching new page. The old Insights, Case studies and Terms pages have no new page yet, so they show "This page isn't here".
