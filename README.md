# Estarian — Foundry-Style 5e Character Sheet (`v1.3.1`)

A standalone **Foundry VTT (`dnd5e`)–inspired** character sheet desktop app and installable web app (PWA), pre-loaded with **Estarian** (Level 5 High Elf Battle Smith Artificer, *Eberron: Forge of the Artificer* / 2024 rules) and full multi-character support.

### Features
- **Full Foundry-Style Sheet:** Dark & Light parchment themes, Play Mode / Edit Mode toggle, Advantage/Normal/Disadvantage rolling, live dice & roll log, Short/Long Rest automation, 2024 Exhaustion math, and print-friendly layout.
- **Plutonium-Style 5e Compendium Importer:** Ships with 5,848+ compiled 5e spells, items, magic items, feats, optional features, Artificer plans, species, backgrounds, and class features — plus a **2-click GitHub auto-updater** pulling the latest release directly from `5etools-mirror-3/5etools-src`.
- **Custom Items, Spells & Features:** Create and edit custom weapons, gadgets, armor, weightless containers (like *Bag of Holding*), multi-mode attacks, `@mod` formulas, and charge pips.
- **Steel Defender Automation:** Tracks **The Crimson Cloak ("Asterion")** with automatic INT & level scaling (`AC`, `HP`, `Rend`, `Repair`, `Steel Bond`).
- **Foundry VTT Export & Discord Rolls:** Export importable `fvtt-Actor-*.json` files and send dice rolls straight to a Discord channel via Webhook URL.
- **Hardened Local Backend:** Per-session 256-bit auth token (`X-Foundry-Token`), strict `Host`/`Origin` validation, CSP headers, atomic disk writes with rolling backups, zip-bomb caps, and strict GitHub/Discord URL allowlists.

---

## Option 1 (Recommended — Zero Antivirus Warnings): Clone & Run from Source

Running directly from source avoids unsigned-`.exe` antivirus and browser warnings completely!

**Requirements:**
- [Python 3.10+](https://www.python.org/downloads/) (check **"Add Python to PATH"**)
- [Node.js 20+](https://nodejs.org/) (only needed once for the first frontend build)

```bash
git clone https://github.com/DevyLG/estarian-foundry-sheet.git
cd estarian-foundry-sheet
```

Then double-click **`run_desktop.bat`**!
- On first run it installs npm packages, builds `dist/index.html`, and launches the app window.
- If `pywebview` is installed (`pip install -r desktop/requirements.txt`), it opens in a native Edge WebView2 desktop window; otherwise it automatically opens Edge/Chrome in standalone `--app=` mode with zero extra Python installs required.
- All character sheets, rolling backups, and downloaded 5e data auto-save inside **`data/`** next to the app.

---

## Option 2: Download Prebuilt Windows `.exe`

Download **`Estarian_Foundry_Sheet.exe`** from the **Releases** tab on GitHub, place it in its own folder (e.g., `Desktop\Estarian\`), and double-click it.
> *Note: Because this is an unsigned personal build, Windows Defender SmartScreen may show a warning once — click **More info → Run anyway**.*

---

## Option 3: Run in Browser / Dev Mode

```bash
npm install
npm run dev
```

Or build the Cloudflare-ready installable PWA with:

```bash
npm run build
```

---

## Updating 5e Data & Setting Up Discord Rolls

1. **Pull Latest 5etools Data:** Click **`5e Importer`** in the top bar → **`Check 5etools Updates`** → **`Download & Install vX.Y.Z`**. Switch the edition filter from `2024 Rules` to **`All Editions`** (or `Artificer Spells` to **`All Classes`**) to import anything from 5e.
2. **Discord Dice Webhook:** Click **`Actors`** → **`App Data & Discord Webhook`**, paste your channel's webhook URL (`Channel Settings → Integrations → Webhooks → New Webhook → Copy Webhook URL`), and click **Save**.
3. **Homebrew JSON:** Click **`Load 5etools JSON`** inside the importer, or drop `.json` files directly into `data/homebrew/` (desktop mode).

---

## Running Tests

```bash
npm test
python -m unittest desktop/test_security.py -v
```

## License

MIT License — see [LICENSE](LICENSE).
