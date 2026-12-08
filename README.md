# Classic Goat Pro (Goat Format EDOPro)

A bilingual (Vietnamese / English) Yu-Gi-Oh! **April 2005 Goat Format** single-player campaign, booster pack simulator, card trader, and deckbuilder built as a custom fork of **EDOPro**, **edopro-android**, and **WindBot**.

## Features
- **Classic Goat Format (April 2005)** card pool (~1,620 unique cards, pre-errata rulings/texts where applicable, Strict Goat 04/2005 & Traditional x1 banlist toggle).
- **7-Rank Single-Player Campaign & Free Duel** powered by native **EDOPro** + **WindBot** AI.
- **Booster Pack Shop, Card Trader, Album & Foil/Alt-Art Finishes** (Normal, Foil, Gold, Prismatic, Millennium).
- **In-Game Hybrid Auto-Updater (`Update` tab)**:
  - Automatically checks `Mintz238/Goat-Format-EDOPro` GitHub Releases on launch (toggleable in **Settings**, default ON).
  - **Lightweight Hot-Patch**: downloads and applies `goat_patch_v*.zip` directly into app storage (UI + card database/scripts/decks) without re-downloading the full ~350 MB APK.
  - **Full APK Self-Update**: downloads the signed APK in-app with SHA-256 verification and launches Android's in-place upgrade installer while preserving all `saves/`.

## Repository Layout
- `version.json` — Central version metadata (`versionName`, `appVersionCode`, `contentVersion`, GitHub repo target).
- `app/` — React + TypeScript + Vite lobby UI (used inside Android `WebView` and Electron).
- `android/` — Android wrapper (`GoatLobbyActivity`, `GoatUpdater`, native `EpNativeActivity`, `GoatWindBotRunner`).
- `engine/edopro/` — Customized EDOPro C++ duel client (`--campaign-launch`, `--replay`, telemetry output).
- `engine/windbot/` — Customized WindBot C# AI (`WindBotAndroid` NativeAOT + Goat AI executors).
- `data/` — Curated Goat Format card databases (`cards_en.cdb`, `cards_vi.cdb`), `catalog.json`, `packs.json`, `campaign.json`, `bot_decks/`, `starters/`, `lflists/`.
- `assets/` — Custom duel mats, character portraits, pack art, Pharaoh skin, and audio.
- `tools/` — Python pipeline scripts (`build_goat_pool.py`, `prepare_android_assets.py`, `publish_release.py`, etc.).

## Building from Source
1. **Lobby UI**:
   ```bash
   cd app
   npm install
   npm run build
   ```
2. **Android Assets & Release APK**:
   - Configure `android/local.properties` with `sdk.dir=...` and your signing keystore (`keystore=...`, `keystore.password=...`, `key=...`, `key.password=...`).
   - Place prebuilt native `.so` / WindBot runtime outputs (or build `engine/edopro` and `engine/windbot`), then run:
   ```bash
   python tools/prepare_android_assets.py
   cd android
   ./gradlew assembleRelease
   ```

## Publishing Updates (GitHub + APK + Release + Markdown Log)
Use the all-in-one automation tool (`tools/ship_release.py` or double-click `Ship-Release.bat`) whenever you finish a task. It automatically bumps `version.json`, builds the Lobby UI + signed Release APK (and Hot-Patch zip when native/Java code did not change), updates `RELEASES.md` and `docs/releases/v<ver>.md`, audits and pushes to `origin/main`, and publishes the GitHub Release + `update_manifest.json`:

```bash
# Auto-detect mode (recommended): builds APK + Hot-Patch if UI/data changed, or full APK if Java/C++/C# changed
python tools/ship_release.py --summary "Add Toon Table of Contents" --notes-vi "Thêm lá Toon Table of Contents" --notes-en "Added Toon Table of Contents"

# Lightweight Hot-Patch only (skip rebuilding APK)
python tools/ship_release.py --mode patch-only --summary "Fix card text"

# Force full APK bump
python tools/ship_release.py --mode apk --bump minor --summary "Engine update"

# Preview without modifying files or pushing
python tools/ship_release.py --dry-run --summary "Preview"
```

See [RELEASES.md](RELEASES.md) for the full release history.

(For standalone GitHub Release asset uploads without git commit/Markdown logging, `tools/publish_release.py` is also available.)

## Upstream Credits & Licenses
This project is a fork and modification of the following open-source projects:
- **EDOPro** (`edo9300/edopro`) — base commit `e34c0b9566c7d2ce0c28ca59bb434bf99458746b`
- **edopro-android** (`edo9300/edopro-android`) — base commit `36517642ce8151d9e6e5fb1acb801dfa7a8ef1f5` (GPLv3 / see `android/LICENSE` and `android/COPYING`)
- **WindBot** (`ProjectIgnis/windbot`) — base commit `bffe6b62679c8b2fafea8f59740e03a132517da4`

See the respective license files in `android/` and `engine/` for full terms.
