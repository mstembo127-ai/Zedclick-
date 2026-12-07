require("dotenv").config();
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const SECRET = process.env.ORDER_SIGNING_SECRET || crypto.randomBytes(32).toString("hex");
const ADMIN_KEY = (process.env.ADMIN_API_KEY || "").trim();
const AUTO_APPROVE_SANDBOX = process.env.AUTO_APPROVE_SANDBOX === "true";
const DOWNLOAD_BASE_URL = (process.env.DOWNLOAD_BASE_URL || "").replace(/\/+$/, "");
const DOWNLOADS_FILE = path.resolve(process.env.DOWNLOADS_FILE || path.join(__dirname, "downloads.json"));

function loadDownloadMap() {
  try {
    if (!fs.existsSync(DOWNLOADS_FILE)) return {};
    return JSON.parse(fs.readFileSync(DOWNLOADS_FILE, "utf8"));
  } catch (err) {
    console.error("Failed to load downloads.json:", err.message);
    return {};
  }
}

function resolveDownloadUrl(sku) {
  const map = loadDownloadMap();
  const entry = map[sku];
  const direct = typeof entry === "string" ? entry : entry?.url;
  if (direct && /^https?:\/\//i.test(direct.trim())) {
    return direct.trim();
  }
  if (DOWNLOAD_BASE_URL) {
    return `${DOWNLOAD_BASE_URL}/${encodeURIComponent(sku)}`;
  }
  return null;
}
const ORDERS_DB_FILE = path.resolve(process.env.ORDERS_DB_FILE || path.join(__dirname, "orders.json"));

// Authoritative server-side catalog (all 59 SKUs matching index.html)
const CATALOG = {
  "gta5-pc": { name: "GTA 5 - PC Full Game", price: 25 },
  "fifa26-pc": { name: "FIFA 26 - PC Game", price: 30 },
  "cod-blackops": { name: "Call of Duty: Black Ops - PC Full Game", price: 25 },
  "mortal-kombat": { name: "Mortal Kombat - PC Full Game", price: 20 },
  "gta6-pc": { name: "Grand Theft Auto VI (GTA 6) - Pre-Order / PC Pack", price: 40 },
  "g12-maths-papers": { name: "Grade 12 Maths Past Papers 2015-2024", price: 10 },
  "g12-bio-papers": { name: "Grade 12 Biology Papers + Answers", price: 10 },
  "ebook-money-online": { name: "How To Make Money Online - Ultimate Beginners Guide", price: 15 },
  "ebook-billionaire-secret": { name: "The Billionaires Secret - Herbert Tabin", price: 20 },
  "ebook-path-wealth": { name: "How To Become A Billionaire - Path To Wealth", price: 20 },
  "ebook-love-secrets": { name: "True Love & Relationship Secrets Ebook", price: 15 },
  "ebook-weight-loss": { name: "How To Lose Weight Fast And Safely Ebook", price: 15 },
  "biz-plan-zm": { name: "Business Plan Template - Zambia", price: 10 },
  "movies-action-20": { name: "Action Blockbusters Mega Movie Pack (20 HD Movies)", price: 20 },
  "movies-animated-9": { name: "Animated & Fantasy Movies Pack (9 HD Movies)", price: 15 },
  "movies-nollywood": { name: "Trending Nollywood / Nigerian Movies Pack", price: 15 },
  "movies-zambian": { name: "Zambian Cinema Pack (6 Featured Films)", price: 15 },
  "movies-nh-50": { name: "Nollywood & Hollywood Movies Pack (50 Movies)", price: 15 },
  "sw-office2024": { name: "Microsoft Office 2024 + Windows 11 Pro", price: 20 },
  "sw-capcut-canva": { name: "CapCut Pro + Canva Pro - 1 Year", price: 20 },
  "course-forex": { name: "Learn Forex Trading Course - Beginner to Pro", price: 45 },
  "course-photoshop": { name: "Learn Graphic Design with Photoshop", price: 25 },
  "g9-science-papers": { name: "Grade 9 Science Papers", price: 10 },
  "rdr2-pc": { name: "Red Dead Redemption 2 - PC Full Game", price: 30 },
  "efootball-pes-pc": { name: "eFootball / PES PC Edition + Latest Patch", price: 20 },
  "g12-chem-phys-papers": { name: "Grade 12 Chemistry & Physics Past Papers (2015-2024)", price: 15 },
  "g7-all-papers": { name: "Grade 7 All-Subjects Past Papers Bundle", price: 12 },
  "ebook-zm-hustle": { name: "Zambia Side Hustle & Agribusiness Startup Guide", price: 15 },
  "movies-action-thriller-15": { name: "High-Octane Action & Thriller Series Pack (15 HD Titles)", price: 20 },
  "sw-adobe-ps-pr": { name: "Adobe Photoshop & Premiere Pro Bundle (Windows)", price: 25 },
  "course-excel-data": { name: "Practical Excel & Data Analysis Mastery Course", price: 25 },
  "cyberpunk-2077-pc": { name: "Cyberpunk 2077 - PC Full Game", price: 35 },
  "nfs-unbound-pc": { name: "Need for Speed Unbound - PC Racing Game", price: 25 },
  "minecraft-pc-mobile": { name: "Minecraft PC & Mobile Edition Pack", price: 15 },
  "god-of-war-pc": { name: "God of War - PC Action Adventure", price: 30 },
  "g12-eng-civic-papers": { name: "Grade 12 English & Civic Education Past Papers", price: 12 },
  "g12-geo-comm-papers": { name: "Grade 12 Geography & Commerce Past Papers", price: 12 },
  "g9-maths-eng-papers": { name: "Grade 9 Mathematics & English Past Papers", price: 10 },
  "ebook-budgeting-zmw": { name: "Smart Personal Budgeting & Saving Ebook", price: 12 },
  "ebook-speaking-interview": { name: "Public Speaking & Interview Confidence Guide", price: 15 },
  "movies-scifi-12": { name: "Sci-Fi & Space Blockbusters Pack (12 HD Movies)", price: 18 },
  "movies-comedy-family-15": { name: "Comedy & Family Weekend Pack (15 HD Movies)", price: 15 },
  "sw-vlc-winrar-pdf": { name: "VLC Media Player Pro + WinRAR + PDF Reader Pack", price: 10 },
  "sw-antivirus-optimizer": { name: "Antivirus & PC Performance Optimizer Suite", price: 15 },
  "course-social-media": { name: "Social Media Marketing & Content Creation Course", price: 25 },
  "course-web-html-css": { name: "Web Design & HTML/CSS Crash Course", price: 30 },
  "course-customer-sales": { name: "Customer Service & Sales Mastery Training", price: 20 },
  "course-freelancing": { name: "Freelancing & Remote Work Starter Course", price: 25 },
  "bundle-g12-all": { name: "All Grade 12 Past Papers Mega Bundle (8 Subjects)", price: 30 },
  "bundle-gta5-fifa26": { name: "GTA 5 + FIFA 26 PC Combo", price: 45 },
  "bundle-creator-pro": { name: "Office 2024 + CapCut Pro + Canva Pro Bundle", price: 35 },
  "ecz-single-paper": { name: "ECZ Past Paper PDF + Marking Scheme", price: 10 },
  "cv-pro": { name: "Professional CV (24hr Service)", price: 40 },
  "letter-app": { name: "Application Letter (24hr Service)", price: 25 },
  "letter-resign": { name: "Resignation Letter (24hr Service)", price: 25 },
  "cv-bundle": { name: "CV + Application Letter (24hr Service)", price: 60 },
  "web-starter": { name: "Starter Website Package", price: 850 },
  "web-business": { name: "Business Website Package", price: 1800 },
  "web-ecommerce": { name: "E-commerce Website Package", price: 3200 }
};

// Persistent JSON file store for orders & tokens
const orders = new Map();
const downloadTokens = new Map();

function loadDatabase() {
  try {
    if (!fs.existsSync(ORDERS_DB_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(ORDERS_DB_FILE, "utf8"));
    if (Array.isArray(raw.orders)) {
      for (const o of raw.orders) {
        if (o && o.orderId) orders.set(o.orderId, o);
      }
    }
    if (Array.isArray(raw.tokens)) {
      for (const t of raw.tokens) {
        if (t && t.token) downloadTokens.set(t.token, t);
      }
    }
  } catch (err) {
    console.error("Failed to load orders database:", err.message);
  }
}

function saveDatabase() {
  try {
    const payload = JSON.stringify({
      orders: Array.from(orders.values()),
      tokens: Array.from(downloadTokens.values())
    }, null, 2);
    const tmpFile = `${ORDERS_DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, payload, "utf8");
    fs.renameSync(tmpFile, ORDERS_DB_FILE);
  } catch (err) {
    console.error("Failed to persist orders database:", err.message);
  }
}

loadDatabase();

app.use(helmet({
  contentSecurityPolicy: false // index.html defines its own CSP meta tag for fonts/icons
}));
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || true,
  methods: ["GET", "POST"]
}));
app.use(express.json({ limit: "32kb" }));
// Block access to sensitive server files, dotfiles (.env), and JSON data files
app.use((req, res, next) => {
  const reqPath = decodeURIComponent(req.path || "");
  if (/\/\./.test(reqPath) || /\.(json|env|md|log)$/i.test(reqPath) || /^\/server\.js$/i.test(reqPath)) {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
});

const publicDir = fs.existsSync(path.join(__dirname, "public"))
  ? path.join(__dirname, "public")
  : __dirname;
app.use(express.static(publicDir, { dotfiles: "deny" }));

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again later." }
});

function normalizeZambiaPhone(raw = "") {
  const digits = String(raw).replace(/[^\d+]/g, "");
  if (/^0(9[567]|7[567])\d{7}$/.test(digits)) return digits;
  if (/^\+?260(9[567]|7[567])\d{7}$/.test(digits)) {
    return "0" + digits.replace(/^\+?260/, "");
  }
  return null;
}

function signOrderPayload(payload) {
  return crypto.createHmac("sha256", SECRET).update(payload).digest("hex");
}

function getOrderDownloadLinks(order) {
  if (order.status !== "paid") return [];
  return order.items
    .map(i => ({
      sku: i.sku,
      name: i.name,
      url: resolveDownloadUrl(i.sku)
    }))
    .filter(item => Boolean(item.url));
}

function requireAdmin(req, res, next) {
  if (!ADMIN_KEY) {
    return res.status(503).json({ error: "Admin endpoints disabled: ADMIN_API_KEY is not configured in .env." });
  }
  const provided = String(req.headers["x-admin-key"] || "");
  if (provided.length !== ADMIN_KEY.length ||
      !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(ADMIN_KEY))) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

// Optional MTN MoMo Collections API integration
async function initiateMomoRequestToPay(order) {
  const { MOMO_BASE_URL, MOMO_SUBSCRIPTION_KEY, MOMO_API_USER, MOMO_API_KEY, MOMO_TARGET_ENV } = process.env;
  if (!MOMO_SUBSCRIPTION_KEY || !MOMO_API_USER || !MOMO_API_KEY) {
    return { initiated: false };
  }
  const basicAuth = Buffer.from(`${MOMO_API_USER}:${MOMO_API_KEY}`).toString("base64");
  const tokenRes = await fetch(`${MOMO_BASE_URL}/collection/token/`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Ocp-Apim-Subscription-Key": MOMO_SUBSCRIPTION_KEY
    }
  });
  if (!tokenRes.ok) return { initiated: false };
  const { access_token } = await tokenRes.json();

  const referenceId = crypto.randomUUID();
  const payRes = await fetch(`${MOMO_BASE_URL}/collection/v1_0/requesttopay`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${access_token}`,
      "X-Reference-Id": referenceId,
      "X-Target-Environment": MOMO_TARGET_ENV || "sandbox",
      "Ocp-Apim-Subscription-Key": MOMO_SUBSCRIPTION_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      amount: String(order.totalZMW),
      currency: "ZMW",
      externalId: order.orderId,
      payer: { partyIdType: "MSISDN", partyId: `260${order.phone.slice(1)}` },
      payerMessage: `Zedclick Order ${order.orderId}`,
      payeeNote: order.orderId
    })
  });
  return { initiated: payRes.status === 202, providerRef: referenceId };
}

async function checkMomoStatus(order) {
  const { MOMO_BASE_URL, MOMO_SUBSCRIPTION_KEY, MOMO_API_USER, MOMO_API_KEY, MOMO_TARGET_ENV } = process.env;
  if (!order.providerRef || !MOMO_SUBSCRIPTION_KEY || !MOMO_API_USER || !MOMO_API_KEY) {
    return order.status;
  }
  const basicAuth = Buffer.from(`${MOMO_API_USER}:${MOMO_API_KEY}`).toString("base64");
  const tokenRes = await fetch(`${MOMO_BASE_URL}/collection/token/`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Ocp-Apim-Subscription-Key": MOMO_SUBSCRIPTION_KEY
    }
  });
  if (!tokenRes.ok) return order.status;
  const { access_token } = await tokenRes.json();

  const statusRes = await fetch(`${MOMO_BASE_URL}/collection/v1_0/requesttopay/${order.providerRef}`, {
    headers: {
      Authorization: `Bearer ${access_token}`,
      "X-Target-Environment": MOMO_TARGET_ENV || "sandbox",
      "Ocp-Apim-Subscription-Key": MOMO_SUBSCRIPTION_KEY
    }
  });
  if (!statusRes.ok) return order.status;
  const data = await statusRes.json();
  if (data.status === "SUCCESSFUL") {
    order.status = "paid";
    order.paidAt = new Date().toISOString();
    saveDatabase();
  } else if (data.status === "FAILED") {
    order.status = "failed";
    saveDatabase();
  }
  return order.status;
}

// 1. Create a tamper-evident order
app.post("/api/orders", orderLimiter, async (req, res) => {
  const { items, phone, network, txRef, notes } = req.body || {};
  const validPhone = normalizeZambiaPhone(phone);
  if (!validPhone) {
    return res.status(400).json({ error: "Invalid Zambian phone number." });
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 25) {
    return res.status(400).json({ error: "Order items are required." });
  }

  let totalZMW = 0;
  const normalizedItems = [];
  for (const entry of items) {
    const prod = entry && typeof entry.sku === "string" ? CATALOG[entry.sku] : null;
    const qty = parseInt(entry?.qty, 10);
    if (!prod || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return res.status(400).json({ error: "Invalid product or quantity." });
    }
    totalZMW += prod.price * qty;
    normalizedItems.push({ sku: entry.sku, name: prod.name, qty, unitPrice: prod.price });
  }

  const orderId = "ZC-" + crypto.randomBytes(4).toString("hex").toUpperCase();
  const net = network === "airtel" ? "airtel" : "momo";
  const cleanTxRef = txRef ? String(txRef).trim().slice(0, 40) : null;
  const signature = signOrderPayload(`${orderId}|${totalZMW}|${validPhone}|${net}`);

  const order = {
    orderId,
    items: normalizedItems,
    totalZMW,
    phone: validPhone,
    network: net,
    txRef: cleanTxRef,
    notes: String(notes || "").slice(0, 400),
    status: AUTO_APPROVE_SANDBOX ? "paid" : "pending",
    providerRef: null,
    signature,
    createdAt: new Date().toISOString(),
    paidAt: AUTO_APPROVE_SANDBOX ? new Date().toISOString() : null
  };

  if (order.status === "pending" && order.network === "momo") {
    try {
      const momo = await initiateMomoRequestToPay(order);
      if (momo.initiated) order.providerRef = momo.providerRef;
    } catch (_) {
      // Keep order pending for webhook or admin approval
    }
  }

  orders.set(orderId, order);
  saveDatabase();

  return res.status(201).json({
    orderId: order.orderId,
    totalZMW: order.totalZMW,
    network: order.network,
    status: order.status,
    signature: order.signature,
    downloadLinks: getOrderDownloadLinks(order)
  });
});

// 2. Poll order status & unlock downloadLinks automatically when paid
app.get("/api/orders/:orderId/status", async (req, res) => {
  const order = orders.get(String(req.params.orderId || "").toUpperCase());
  if (!order) {
    return res.status(404).json({ error: "Order not found." });
  }

  if (order.status === "pending" && order.network === "momo" && order.providerRef) {
    try {
      await checkMomoStatus(order);
    } catch (_) {
      // Ignore transient upstream errors while polling
    }
  }

  return res.json({
    orderId: order.orderId,
    status: order.status,
    totalZMW: order.totalZMW,
    downloadLinks: getOrderDownloadLinks(order)
  });
});

// 3. Automated payment webhooks
app.post("/api/webhooks/momo", (req, res) => {
  const secret = process.env.MOMO_WEBHOOK_SECRET;
  if (secret && req.headers["x-webhook-secret"] !== secret) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const { externalId, status } = req.body || {};
  const order = orders.get(String(externalId || "").toUpperCase());
  if (order && status === "SUCCESSFUL") {
    order.status = "paid";
    order.paidAt = new Date().toISOString();
    saveDatabase();
  }
  return res.json({ ok: true });
});

app.post("/api/webhooks/airtel", (req, res) => {
  const secret = process.env.AIRTEL_WEBHOOK_SECRET;
  if (secret && req.headers["x-webhook-secret"] !== secret) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const { transaction } = req.body || {};
  const order = orders.get(String(transaction?.id || "").toUpperCase());
  if (order && transaction?.status_code === "TS") {
    order.status = "paid";
    order.paidAt = new Date().toISOString();
    saveDatabase();
  }
  return res.json({ ok: true });
});

// 4. Admin endpoints (requires ADMIN_API_KEY in .env)
app.get("/api/admin/orders", requireAdmin, (req, res) => {
  return res.json({ orders: Array.from(orders.values()).reverse() });
});

function handleMarkPaid(req, res) {
  const order = orders.get(String(req.params.orderId || "").toUpperCase());
  if (!order) return res.status(404).json({ error: "Order not found." });

  order.status = "paid";
  order.paidAt = new Date().toISOString();

  const token = crypto.randomBytes(24).toString("hex");
  downloadTokens.set(token, {
    token,
    orderId: order.orderId,
    items: order.items,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    usesLeft: 3
  });
  saveDatabase();

  return res.json({
    status: "paid",
    orderId: order.orderId,
    downloadLinks: getOrderDownloadLinks(order),
    downloadToken: token,
    downloadEndpoint: `/api/downloads/${token}`
  });
}

app.post("/api/admin/orders/:orderId/mark-paid", requireAdmin, handleMarkPaid);
app.post("/api/orders/:orderId/verify-payment", requireAdmin, handleMarkPaid);

// 5. Token-gated download endpoint
app.get("/api/downloads/:token", (req, res) => {
  const record = downloadTokens.get(req.params.token);
  if (!record || Date.now() > record.expiresAt || record.usesLeft <= 0) {
    return res.status(403).json({ error: "Invalid or expired download token." });
  }

  record.usesLeft -= 1;
  saveDatabase();

  const links = record.items
    .map(i => ({
      sku: i.sku,
      name: i.name,
      url: resolveDownloadUrl(i.sku)
    }))
    .filter(item => Boolean(item.url));

  return res.json({ orderId: record.orderId, remainingUses: record.usesLeft, links });
});

app.listen(PORT, () => {
  console.log(`Zedclick secure store running at http://localhost:${PORT}`);
});