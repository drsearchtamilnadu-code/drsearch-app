# DR.SEARCH website

Plain HTML and CSS. No build step. `index.html` is at the top level.

## Put it online with Cloudflare Pages

1. Cloudflare dashboard > Workers & Pages > Create > Pages > Upload assets.
2. Name the project (for example `drsearch-website`) and upload this ZIP. Deploy, then check the `.pages.dev` link.
3. When you are happy with it, open the project > Custom domains and add `drsearch.in`. This replaces the site that is there now, so keep a copy of the old one first.

Leave the MX and TXT records in DNS as they are. They run your email.

## Changing details

- Address and phone: in the footer of every page, `contact.html`, `privacy.html`, and the `application/ld+json` block in `index.html` and `contact.html`.
- When the app is released: change "Coming soon for Android" and the "Tell me when it's ready" buttons in `index.html` and `app.html`, the app question in `index.html`, and "Our app is not released yet" in `privacy.html`.

## Old links

`_redirects` sends the old drsearch.in service, industry, audit and privacy addresses to the matching new page. The old Insights, Case studies and Terms pages have no new page yet, so they show "This page isn't here".
