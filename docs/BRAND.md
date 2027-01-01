# DR.SEARCH brand system (Android app)

All colours live in `mobile/src/lib/theme.ts`. Screens must use theme tokens, never hex values.

| Token | Hex | Use |
| --- | --- | --- |
| royal | #073B8F | Navigation and branding: headers, bottom tab bar, login hero, splash, adaptive icon background |
| electric | #0878F9 | The awning, tinted icon circles, chosen tab |
| action | #0A5FE0 | Button fills and links: electric one step deeper, so white text reads at 5.6:1 |
| awning | #A9D1FF | The pale stripe of the awning |
| orange | #FF7900 | Important highlights: negative reviews, approvals needed, errors (as accent bars and tinted badges) |
| gold | #FFB000 | Star ratings, mock-data and pending notices |
| navy | #071A3D | Body text (light theme), background (dark theme) |
| background | #F4F7FC | App background (light theme) |
| white | #FFFFFF | Cards, text on royal and electric |
| success | #16A36A | Replied, active, live |

Derived neutrals (tints of navy): muted text #4A5875 (light) / #A9B6CC (dark), borders #DCE3EF / #1B3567, dark card #0C2550.

## Accessibility (WCAG 2.1 AA)
- Navy on background 16:1, muted on background 6.6:1, white on royal 10.3:1.
- White on electric is only 4.15:1, so buttons use action (5.6:1) instead.
- Orange and gold fail as small text on white (2.6:1 and 1.8:1), so they are only used as fills, bars and badges with navy text.
- Status is never shown by colour alone: every badge has a text label, and star ratings also show the number.

## Look
- **The shop front.** The blue sign with the striped awning from the logo (`components/ShopHeader.tsx`) tops the screens where someone arrives: sign-in, sign-up, Home and the team dashboard. Inner screens stay plain.
- **Type:** Anek Tamil, one family for Tamil and English, loaded in `app/_layout.tsx`. Always spread a `type.*` style so text gets it. `fontWeight` 400 to 800 works; on Android 9 and older the phone thickens the regular weight itself.
- **Panels** have a border and no shadow. Only things that float (round buttons) use `shadow`.
- **Choices:** `Segmented` for two or three, `Chips` for more. **Saving:** `BottomBar` keeps the button in reach. **Dates:** `DateTimeField`, never typed.
- **Motion:** the awning rolls down once. Everything else only answers a tap.

## Tokens
Spacing 4 / 8 / 12 / 16 / 24 / 32. Radius 8 / 12 / 18 / 26. Type: display 32/700, title 23/700, heading 17/600, body 16/400, label 14/600, caption 13.5/500.
