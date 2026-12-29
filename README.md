# TubeScript.free — Free YouTube to Transcript

A fast, accurate, professional **YouTube to Transcript** web app with **zero paid API keys**, **zero database**, and **100% free hosting** on Vercel or locally with Node.js.

## Features
- **Fast & Accurate Extraction** — Uses YouTube's public Innertube API with watch-page fallback, duration normalization, duplicate-line cleanup, and in-memory TTL caching.
- **Side-by-Side Synced Player** — Click any line to seek the YouTube video; active line highlights & auto-scrolls during playback.
- **Instant Local Insights (100% Free, Zero AI Cost)** — Extractive TL;DR summary, top keyword chips (click to filter!), reading time, and speaking pace (WPM).
- **Dark / Light Mode** — Clean SaaS design with persisted theme preference.
- **Recent History** — Automatically stores your last 10 videos in `localStorage` for instant reopening.
- **Inline Edit & Trim Mode** — Double-click any line to fix auto-caption typos, hide sponsors/intros, or strip `[Music]` / `[Applause]`.
- **Smart Exports** — One-click Copy, plus `.TXT`, `.MD` (Markdown for Notion/Obsidian), `.SRT`, `.VTT`, and `.JSON`.
- **Copy Timestamped Link** — Copy a direct `youtu.be/ID?t=SEC` link from any line.
- **Free Translation** — 20+ languages including Hindi, with Google Translate + MyMemory fallback.
- **Free AI Prompt Library** — 9 one-click prompt templates with the transcript auto-attached.
- **Shareable URLs** — Open `?v=VIDEO_ID` directly.
- **Offline / Paste Fallback** — Upload `.SRT` / `.VTT` / `.TXT` or paste raw text.

## Run Locally (Free)
```bash
npm start
```
Open `http://localhost:3000`.

## Deploy Free on Vercel
1. Push this folder to a free GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repo.
3. Click **Deploy** (no environment variables needed — `vercel.json` is preconfigured).
4. Done! You get a free HTTPS URL with serverless `/api/transcript` and `/api/translate` caching.

> **Tip:** Some datacenter IPs occasionally get rate-limited by YouTube. If a video fails on a cloud host, you can run `npm start` locally on your own IP or use the built-in **Import SRT** modal.
