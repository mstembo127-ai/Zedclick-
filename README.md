# Zedclick — Secure Digital Store

## Included Files
- `index.html` — Hardened storefront (CSP headers, XSS/input sanitization, Zambian MoMo validation, and live backend order signing).
- `server.js` — Node.js/Express backend with `helmet`, `cors`, rate-limiting, HMAC-SHA256 order signing, admin payment verification, and one-time download tokens.
- `package.json` — Dependencies and start script.
- `.env.example` — Environment variables template.

## Quick Local Test
1. Extract the ZIP folder and open a terminal inside it.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` (optional for local testing):
   ```bash
   cp .env.example .env
   ```
4. Start the server:
   ```bash
   npm start
   ```
5. Open `http://localhost:4000` in your browser, add a product, and test the Mobile Money checkout!
