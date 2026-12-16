# DR.SEARCH brand system (Android app)

All colours live in `mobile/src/lib/theme.ts`. Screens must use theme tokens, never hex values.

| Token | Hex | Use |
| --- | --- | --- |
| royal | #073B8F | Navigation and branding: headers, bottom tab bar, login hero, splash, adaptive icon background |
| electric | #0878F9 | Primary actions: buttons, links, focused inputs, pull-to-refresh |
| orange | #FF7900 | Important highlights: negative reviews, approvals needed, errors (as accent bars and tinted badges) |
| gold | #FFB000 | Star ratings, mock-data and pending notices |
| navy | #071A3D | Body text (light theme), background (dark theme) |
| background | #F4F7FC | App background (light theme) |
| white | #FFFFFF | Cards, text on royal and electric |
| success | #16A36A | Replied, active, live |

Derived neutrals (tints of navy): muted text #4A5875 (light) / #A9B6CC (dark), borders #DCE3EF / #1B3567, dark card #0C2550.

## Accessibility (WCAG 2.1 AA)
- Navy on background 16:1, muted on background 6.6:1, white on royal 10.3:1.
- White on electric is 4.15:1, so button labels are 18px bold (large text, needs 3:1).
- Orange and gold fail as small text on white (2.6:1 and 1.8:1), so they are only used as fills, bars and badges with navy text.
- Status is never shown by colour alone: every badge has a text label, and star ratings also show the number.

## Tokens
Spacing 4 / 8 / 12 / 16 / 24 / 32. Radius 8 / 12 / 16 / 24. Cards: 16 radius, hairline border, soft navy shadow (elevation 2). Type: display 28/800, title 20/700, heading 16/700, body 15/400, label 13/600, caption 12/500.
