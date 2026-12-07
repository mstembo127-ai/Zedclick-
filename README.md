# Zedclick — Secure Digital Store

## Included Files
- `index.html` — Production storefront (CSP headers, XSS/input sanitization, Zambian MoMo validation, and live backend status polling).
- `styles.css` — Pre-compiled static stylesheet (no runtime Tailwind Play CDN).
- `og-preview.jpg` — 1200×630 Open Graph / WhatsApp / Facebook link preview banner.
- `sw-adobe-ps-pr.jpg` — Extracted product image for Adobe Photoshop & Premiere Pro Bundle.
- `server.js` — Node.js/Express backend with `helmet`, `cors`, rate-limiting, HMAC-SHA256 order signing, persistent JSON order storage (`orders.json`), MTN MoMo / Airtel Money API & webhook support, and instant download delivery.
- `package.json` — Dependencies and start script.
- `.env.example` — Environment variables template.

## Quick Setup
1. Place all files (including your 13 product `.jpg` images) in one folder.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create `.env` from `.env.example` and set strong secrets for `ORDER_SIGNING_SECRET` and `ADMIN_API_KEY`:
   ```bash
   cp .env.example .env
   ```
4. Replace the `DOWNLOAD_BASE_URL` / `DOWNLOAD_LINKS` entries in `server.js` (or `.env`) with your real file download URLs.
5. Start the server:
   ```bash
   npm start
   ```
6. Open `http://localhost:4000` in your browser.
