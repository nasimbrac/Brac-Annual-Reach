# BRAC Annual Reach Dashboard — Project Overview

## What Is This?

A data dashboard that gives BRAC directors a **bird's-eye view** of BRAC's entire institutional footprint across Bangladesh for FY2025. The story is: *see everything at a glance, then drill down into any dimension — geography, programme, district, strategic focus, or SDG alignment.*

Built as a pure static web app (HTML + CSS + JS, zero build tools) served from a single `dashboard.html`.

---

## Current Status

| Item | Status |
|------|--------|
| Main dashboard | ✅ Live (local: `http://localhost:8000/dashboard.html`) |
| Data loaded | ✅ `data.json` — 4,129 records, 15 programmes, 64 districts, FY2025 |
| Home (Lobby) | ✅ KPI strip, map, division table, programme wheel, SDG grid |
| Footprint Map | ✅ Choropleth + geo cluster filters + district table |
| Programmes | ✅ All 15 programmes with profile detail |
| Districts | ✅ All 64 districts with full profile |
| Strategic Focus | ✅ 7 pillars with SP-03 → 20M target tracking |
| SDG Alignment | ✅ 17 SDG tiles + per-SDG detail cards |
| Chatbot | ✅ Keyword-based search assistant (bottom-right FAB) |
| MF Deep-Dive page | 🔄 **In progress** (see `mf/` folder) |
| Netlify hosting | 📋 Planned — `netlify.toml` ready |

---

## Pages & Routes

All pages live in one `dashboard.html` file using hash-based routing:

| Route | Page | Description |
|-------|------|-------------|
| `#lobby` | Home | Bird's-eye KPIs, preview map, programme doughnut, SDG grid |
| `#footprint` | Footprint | Full choropleth map + geo cluster filters + district table |
| `#programmes` | Programmes | Searchable programme list + operational logic detail |
| `#districts` | Districts | Searchable district list + full district profile |
| `#pillars` | Strategic Focus | 7 strategic pillar cards with 2030 progress bars |
| `#sdg` | SDG | 17-tile SDG matrix + per-SDG programme detail cards |
| `mf/index.html` | **MF Deep Dive** | Dedicated Microfinance page (separate HTML, real-time XLS) |

---

## Tech Stack

| Layer | Tool |
|-------|------|
| Markup | HTML5 (single file `dashboard.html`) |
| Styling | Tailwind CSS (CDN, JIT) + custom CSS variables |
| Fonts | Google Fonts: Manrope (body), Newsreader (display/numbers) |
| Icons | Material Symbols Outlined (Google) |
| Maps | Leaflet.js 1.9.4 + CartoDB tiles |
| Charts | Chart.js 4.4.1 (doughnut on lobby) |
| XLS parsing | SheetJS (xlsx.js) — used in MF page only |
| Language | Vanilla JavaScript (ES2020, no framework) |
| Server | Python `http.server` (dev), Netlify (prod) |

---

## Data Sources

### `data.json` (main dataset)
- **4,129 records** — one row per programme × district × metric × disaggregation
- **15 programmes**: BEP, BHP, BYP, CCP, DRMP, IDP, MEP, **MF**, Migration, SDP, SELP, TBCP, UDP, UPGP, WASH
- **64 districts** × **8 divisions**
- Key fields: `programmes`, `district_code`, `division`, `district`, `year`, `metric_name`, `metric_rename`, `value`, `disaggregation`, `unit`, `metric_type`, `strategic_pillar`, `primary_sdg`, `district_lat`, `district_long`
- Refreshes: polled every 5 seconds for live updates

### `DistrictWiseMFData_20250519_both.xlsx` (MF operational data)
- **64 rows** — one per MF district, **35 columns**
- Key metrics: total borrowers, clients, outstanding portfolio, savings, staff (M/F/total), female-led branches, OD ratio, HR costs, bandwidth, downtime %, branch tenure
- Join key: `District_Code` matches `district_code` in data.json
- Loaded in real time by the MF page via SheetJS (no pre-conversion needed)

### `bd-districts.geojson`
- GeoJSON polygons for all 64 Bangladesh districts
- Used by Leaflet maps for choropleth rendering

---

## File Structure

```
brac_das/
├── dashboard.html              # Main SPA (all 6 routes)
├── data.json                   # Programme data (4,129 records)
├── bd-districts.geojson        # District GeoJSON for maps
├── DistrictWiseMFData_20250519_both.xlsx  # MF operational data (real-time)
├── logo.png                    # BRAC logo
├── netlify.toml                # Netlify hosting config
├── PROJECT_OVERVIEW.md         # This file
├── sdg-icons/                  # SDG icon images (sdg-1.png … sdg-17.png)
│   └── sdg-[1-17].png
├── js/
│   ├── constants.js            # Metadata: programmes, pillars, SDGs, geo clusters
│   ├── state.js                # Global state + formatters (fmt, fmtBDT, countUp)
│   ├── calc.js                 # Data aggregation functions
│   ├── maps.js                 # Leaflet map renderers (lobby + footprint)
│   ├── render.js               # DOM rendering for all 6 routes
│   └── router.js               # Hash router + data fetch + init
├── chatbot.js                  # Keyword search chatbot
└── mf/
    └── index.html              # MF Deep-Dive page (standalone, reads XLS live)
```

---

## MF Deep-Dive Page (`mf/index.html`)

A **dedicated Microfinance dashboard** that tells the full MF story in 5 sections:

1. **Scale** — Total borrowers, women %, loan portfolio (from `data.json`)
2. **Products** — Dabi vs Progoti split + outstanding portfolio & savings (from XLS)
3. **Geography** — 64-district choropleth map coloured by borrower intensity
4. **District Table** — All 64 districts with borrowers, outstanding, savings, OD ratio (merged data)
5. **Operations** — Staff, female-led branches, risk ratio, tech health (from XLS)

**Data loading approach:**
- Page loads, fetches `../data.json` + `../DistrictWiseMFData_20250519_both.xlsx` + GeoJSON in parallel
- SheetJS parses the XLS in-browser (no conversion needed)
- Records joined on `district_code` field
- Update the XLS file → refresh page = live updated data

---

## How to Run Locally

```bash
# From project root
python -m http.server 8000

# Open:
# Main dashboard:  http://localhost:8000/dashboard.html
# MF page:         http://localhost:8000/mf/
```

---

## Netlify Hosting

Config file `netlify.toml` is ready at project root.

**Deploy steps:**
1. Go to [netlify.com](https://netlify.com) → "Add new site"
2. Option A: Drag & drop the entire `brac_das/` folder
3. Option B: Push to GitHub → connect repo to Netlify (auto-deploy on push)

No build command required — pure static files.

---

## Script Load Order (dashboard.html)

Order matters — each file depends on the previous:

```
constants.js  →  state.js  →  calc.js  →  maps.js  →  render.js  →  router.js  →  chatbot.js
```

---

## Key Design Decisions

| Decision | Reason |
|----------|--------|
| Single HTML file for main dashboard | Easier to share, no routing complexity, fast load |
| Hash-based routing (`#lobby`, `#footprint`, etc.) | Works on static hosts without server config |
| `data.json` polled every 5s | Simulates live data updates without a backend |
| SheetJS for XLS in MF page | Allows BRAC to update the Excel file directly — no conversion step |
| Separate `mf/index.html` | MF has significantly richer data + operational story; deserves its own page |
| Tailwind CDN (not installed) | Zero build toolchain — anyone can edit and serve |
