# EVA Transport – screenshots of the web app

Real screenshots of the running web app (not mock-ups), taken on **2026-11-29** after the light-mode update
(commit `2a3d23a`). Data comes from the **presentation database** `Eva_Transport_API_Demo` (fictional companies,
people and plates). The site opens in dark mode; light mode is the sun button in the header.

| Folder | Theme | Language | Size |
|---|---|---|---|
| `dark-en/` | Dark (default) | English | 1366 × 860 |
| `dark-ar/` | Dark (default) | Arabic (RTL) | 1366 × 860 |
| `light-en/` | Light | English | 1366 × 860 |
| `light-ar/` | Light | Arabic (RTL) | 1366 × 860 |
| `mobile-light-ar/` | Light | Arabic (RTL) | 390 × 844 (phone) |

Every folder has the same 35 file names:

| Area | Files |
|---|---|
| Public | `landing`, `intro-worker`, `login`, `feature`, `404` |
| Employee | `worker-dashboard`, `worker-map`, `worker-messages`, `worker-notifications`, `worker-report`, `profile` |
| Bus driver | `bus-dashboard`, `bus-map`, `bus-workers`, `bus-status`, `bus-reports`, `bus-messages` |
| Truck driver | `truck-dashboard`, `truck-deliveries`, `truck-map`, `truck-reports` |
| Admin | `admin-dashboard`, `admin-map`, `admin-users`, `admin-companies`, `admin-employees`, `admin-fleet`, `admin-drivers`, `admin-trips`, `admin-reports`, `admin-maintenance`, `admin-analytics`, `admin-messages`, `admin-notifications`, `admin-settings` |

Accounts used: `admin@eva-demo.test`, `hassan.mahmoud@horizon-ceramics.test` (bus driver),
`karim.saeed@horizon-ceramics.test` (truck driver), `nour.ashraf@horizon-ceramics.test` (employee).

Not shown: open dialogs, menus and toasts (each page is captured as it first appears), and the change-password page
(the demo accounts have already chosen their password).

Related: database diagram in [`../ERD.md`](../ERD.md), mobile app design in [`../design/mobile/`](../design/mobile/).
