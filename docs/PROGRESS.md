# EVA Transport – progress: ERD, Figma, Flutter

Task description: `EVA_Master_Prompt_ERD_Figma_Flutter.md` (repository root). Phases run in order 0 → 1 → 2 → 3, and each
phase waits for the owner's "OK" before the next one starts. Talk to the owner in Egyptian Arabic; code, commits and files are in English.

## Status

| Phase | Status | Notes |
|---|---|---|
| 0 – Requirements check | ✅ Done (2026-11-29) | See "Machine setup" below |
| 1 – ERD | ✅ Done, waiting for the owner's OK | `docs/ERD.md`, `docs/ERD.png/.svg`, `docs/erd/`, `docs/ERD.dbml` |
| 2 – Figma | ⏳ Not started | Needs the Figma MCP sign-in first (see below) |
| 3 – Flutter app | ⏳ Not started | Will live in `Mobile/eva_mobile` |

## Next step

**Phase 2 – Figma.** Before starting:
1. The owner signs in to Figma: in the Claude Code message box type `/mcp` → `plugin:figma:figma` → **Authenticate** → sign in → **Allow**.
2. Check that the Figma tools are available (a ToolSearch for "figma" must return tools such as `use_figma` / `create_new_file`).
3. Then follow Phase 2 of the master prompt: web screens → Figma file "EVA Transport – Web" (one page per role, EN + AR),
   a "Design System" page, then the mobile screen list for approval **before** drawing the file "EVA Transport – Mobile".

## Phase 1 – ERD (what was made)

- `docs/erd/schema.mjs` – the single source: 30 tables, 57 relationships, written from
  `Backend/Eva_Transport_API/Data/AppDbContextModelSnapshot.cs` (last migration `20261128200129_NotificationTextTemplates`).
  It was checked against the real dev database `Eva_Transport_API_Dev`: every column, type, nullability, foreign key and ON DELETE rule matches.
- `docs/erd/generate-erd.mjs` – generates everything else from `schema.mjs`:
  - `docs/ERD.md` – 5 Mermaid diagrams, relationship explanations in English and Arabic, a column table per table, notes.
  - `docs/ERD.png` (8362×8386) and `docs/ERD.svg` – full diagram of all business tables.
  - `docs/erd/ERD-fleet`, `ERD-trips`, `ERD-communication`, `ERD-identity` (`.png` and `.svg`) – smaller, easier to read diagrams.
  - `docs/erd/*.mmd` – Mermaid sources, `docs/erd/mermaid-config.json` – render settings.
  - `docs/ERD.dbml` – for dbdiagram.io (validated with `@dbml/cli dbml2sql`: 30 tables, 57 foreign keys).
- No database schema change was made.

Regenerate after a schema change (update `schema.mjs` first):
```powershell
node docs/erd/generate-erd.mjs              # text files + images (uses npx @mermaid-js/mermaid-cli@12.2.0)
node docs/erd/generate-erd.mjs --no-render  # text files only
```
Note: the full diagram is rendered at scale 2 because headless Chromium leaves blank tiles in PNGs larger than ~10 000 px.

## Machine setup (Phase 0 results)

| Tool | Version / location |
|---|---|
| Git | 2.52 |
| .NET SDK | 11.0.100, EF tool `dotnet-ef` 11.0.0 (`dotnet tool restore` in `Backend/`) |
| SQL Server | `localhost` (MSSQLSERVER); databases `Eva_Transport_API` (real), `Eva_Transport_API_Dev` (testing), `Eva_Transport_API_Demo` (presentation) |
| Node.js | 24.21 / npm 11.19 |
| Mermaid CLI | 12.2.0 via `npx` |
| Figma plugin | `figma@anthropic-plugin-directory` installed (user scope). The name in the master prompt (`claude-plugins-official`) does not exist here. Sign-in still needed. |
| Flutter | 3.44.6 stable at `C:\Users\MN-X\source\SDK\flutter` (path without spaces) |
| Android Studio | 2026.2.2 at `C:\Program Files\Android\Android Studio` |
| Android SDK | `%LOCALAPPDATA%\Android\sdk`: platform 36, build-tools 36.1.0, NDK 28.2.13676358, emulator, cmdline-tools (new `android` CLI; `sdkmanager` is deprecated) |
| Emulator | AVD `Pixel_8_API_36` (Google Play, x86_64), data partition 6 GB |
| Windows | Developer Mode on |

**Decisions made by the owner**
- Low disk space (C: ~10 GB free, D: ~9 GB free): the emulator and the Gradle cache live on D:
  user environment variables `ANDROID_AVD_HOME=D:\Android\avd` and `GRADLE_USER_HOME=D:\Android\gradle`.
  Undo: delete these two variables (and the folders).
- Android target only (iOS needs a Mac).
- The owner accepted the Android SDK License Agreement.

**Known harmless warning:** `flutter doctor` shows "Android license status unknown". Flutter looks for text that the old
`sdkmanager --licenses` printed; the new Android CLI no longer prints it. The license file exists and a test app was built and run on the emulator.

**Start the emulator** (the variable must be set in that shell, or open a new terminal after the variable was saved):
```powershell
& "$env:LOCALAPPDATA\Android\sdk\emulator\emulator.exe" -avd Pixel_8_API_36
```

## Test accounts

Dev database (`dotnet run --launch-profile http-dev-data` in `Backend/Eva_Transport_API`): the four accounts in `SETUP_GUIDE.md`
(`admin@eva-dev.test`, `employee@eva-dev.test`, `busdriver@eva-dev.test`, `truckdriver@eva-dev.test`). All four sign in.
The three non-admin accounts already changed their first-login password, so their passwords are **not** the ones in SETUP_GUIDE.md –
ask the owner (never write them into a committed file).

## Things to remember

- Never put test data into `Eva_Transport_API` (real DB). Use `Eva_Transport_API_Dev`.
- `Email&Password.txt` and `How to run the project.txt` in the repository root are the owner's own files – do **not** commit them.
- Run `dotnet build`, `dotnet test`, `npm run build`, `flutter analyze`, `flutter test` after relevant changes; commit at the end of every phase.
