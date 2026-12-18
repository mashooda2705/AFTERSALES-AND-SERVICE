# Bus After-Sales Performance App

A single-page dashboard for the After-Sales Bus Division: income against target by region and category, vehicles repaired, workshop productivity, Yutong and Weichai warranty claims, and settlements.

## Files

- `index.html` – the app (plain HTML, CSS and JavaScript, no build step)
- `data.json` – the figures the app shows

## Running it

Open it through any static web server (GitHub Pages, or `python3 -m http.server` in this folder, then visit http://localhost:8000). Opening `index.html` straight from disk will not load `data.json` in most browsers.

## Data entry in this copy

All pages work here, including MRM entry, claims entry, Edit, Approve, approvals and settings. Entries are saved in the browser you use (localStorage), so each person and each browser keeps its own entries. They are not shared with other users or with the live app.

## Personal AI Platform

The `ai-platform/` folder holds a separate, free-only AI chat platform (FastAPI + React). It does not change the After-Sales app. See [ai-platform/README.md](ai-platform/README.md).
