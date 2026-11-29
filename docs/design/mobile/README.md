# EVA Transport – Mobile design (390×844)

The mobile design for Phase 3 (Flutter app `Mobile/eva_mobile`). It uses exactly the web app's design tokens
(`Frontend/eva-fleet-navigator-main/src/index.css`), the same fonts (Space Grotesk headings, Inter text,
Noto Sans Arabic for Arabic) and the same lucide icons, so it matches the Figma file "EVA Transport – Web"
(page *Design System*).

Why HTML instead of Figma: the Figma Starter plan stopped the Figma MCP after its call limit. The screens are
written as HTML, rendered to PNG, and can be uploaded to a Figma file "EVA Transport – Mobile" later with a few calls
(`upload_assets` – the image POSTs themselves are not MCP calls).

## Files

| Path | What it is |
|---|---|
| `overview/*.png` | One sheet per role (start here) |
| `png/<screen>--<theme>-<lang>.png` | Every screen at 2× (780×1688). All screens in `dark-en`; key screens also `light-en` and `dark-ar` |
| `kit/kit.css` | Tokens (dark / light) and components |
| `kit/icons.json` | lucide icons extracted from the web app's `lucide-react` |
| `ui.mjs` | Shared building blocks (status bar, bottom nav, app bars, lists, sheets, fields, badges) |
| `screens*.mjs` | The screens |
| `texts.mjs` | EN/AR texts reused from the web app's i18n |
| `render.mjs`, `overview.mjs` | Render scripts |

## Re-render

```powershell
cd docs/design/mobile
npm install            # once (puppeteer-core; uses the installed Google Chrome)
node render.mjs        # all screens -> png/   (or: node render.mjs employee-home admin-users)
node overview.mjs      # overview sheets -> overview/
```
Needs internet (Google Fonts, OpenStreetMap tiles for the maps).

## Screens (44 screens, 66 PNGs)

Bottom navigation per role: **Employee** Home · Map · Messages · Alerts · Report – **Bus driver** Home · Route · Workers · Reports · Messages –
**Truck driver** Home · Deliveries · Route · Reports · Messages – **Admin** Dashboard · Map · Manage · Reports · More.

| Group | Screens |
|---|---|
| Shared | splash, sign in, change password (first sign-in), profile, more/settings (language, theme, push, sign out), notifications, conversations, chat, states: loading (skeleton), empty, error (retry), offline banner |
| Employee | home (ETA banner, mini map, next bus, driver call/message, quick messages), live map + ETA card, my reports, report sheet |
| Bus driver | home (trip, progress, next-stop ETA, delay / finish, GPS sharing toggle, pickup preview), route map (next stop, pickup actions), pickup list (picked up / absent), delay sheet, breakdown report sheet, location permission (Android dialog + "Allow all the time" hint), persistent GPS notification |
| Truck driver | home (current delivery, delay / delivered, GPS sharing), deliveries list, delivery detail (start / delay / report), route map, road-problem report sheet |
| Admin | dashboard (KPIs, activity, quick actions), live map (filters, vehicle card), manage hub, users, create-account sheet, companies, employees, fleet (buses / trucks), drivers, trips, maintenance, reports, report detail (attachments, status, assignee, timeline, comment box), analytics |

Light + Arabic variants: sign in, notifications, chat, employee home, employee map, bus driver home, pickup list,
truck driver home, delivery detail, admin dashboard, users, report detail.

## Design rules for the Flutter app

- Touch targets ≥ 44 px (buttons 52 px, list actions 44 px); forms open in bottom sheets.
- Every list has loading (skeleton), empty, error (retry) and offline states; pull to refresh.
- RTL: layouts mirror (navigation order, back arrow, chevrons, progress bars); numbers and plates stay LTR (`<bdi>`).
- Dark is the default theme (like the web), light uses the readable `--*-text` shades for coloured text.
- Data shown is fictional demo data (like the `Eva_Transport_API_Demo` database).
