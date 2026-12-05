require("dotenv").config();
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = process.env.PORT || 4000;
const SECRET = process.env.ORDER_SIGNING_SECRET || crypto.randomBytes(32).toString("hex");
const ADMIN_KEY = process.env.ADMIN_API_KEY || "zedclick-local-admin-test-key";

// Authoritative server-side catalog & protected download links
const CATALOG = {
  "gta5-pc": { name: "GTA 5 - PC Full Game", price: 25, downloadUrl: "https://example.com/protected/gta5" },
  "fifa26-pc": { name: "FIFA 26 - PC Game", price: 30, downloadUrl: "https://example.com/protected/fifa26" },
  "cod-blackops": { name: "Call of Duty: Black Ops - PC Full Game", price: 25, downloadUrl: "https://example.com/protected/cod-blackops" },
  "mortal-kombat": { name: "Mortal Kombat - PC Full Game", price: 20, downloadUrl: "https://example.com/protected/mortal-kombat" },
  "gta6-pc": { name: "Grand Theft Auto VI (GTA 6) - Pre-Order / PC Pack", price: 40, downloadUrl: "https://example.com/protected/gta6" },
  "g12-maths-papers": { name: "Grade 12 Maths Past Papers 2015-2024", price: 10, downloadUrl: "https://example.com/protected/g12-maths" },
  "g12-bio-papers": { name: "Grade 12 Biology Papers + Answers", price: 10, downloadUrl: "https://example.com/protected/g12-bio" },
  "ebook-money-online": { name: "How To Make Money Online - Ultimate Beginners Guide", price: 15, downloadUrl: "https://example.com/protected/money-online" },
  "ebook-billionaire-secret": { name: "The Billionaires Secret - Herbert Tabin", price: 20, downloadUrl: "https://example.com/protected/billionaire-secret" },
  "ebook-path-wealth": { name: "How To Become A Billionaire - Path To Wealth", price: 20, downloadUrl: "https://example.com/protected/path-wealth" },
  "ebook-love-secrets": { name: "True Love & Relationship Secrets Ebook", price: 15, downloadUrl: "https://example.com/protected/love-secrets" },
  "ebook-weight-loss": { name: "How To Lose Weight Fast And Safely Ebook", price: 15, downloadUrl: "https://example.com/protected/weight-loss" },
  "biz-plan-zm": { name: "Business Plan Template - Zambia", price: 10, downloadUrl: "https://example.com/protected/biz-plan" },
  "movies-action-20": { name: "Action Blockbusters Mega Movie Pack (20 HD Movies)", price: 20, downloadUrl: "https://example.com/protected/action-20" },
  "movies-animated-9": { name: "Animated & Fantasy Movies Pack (9 HD Movies)", price: 15, downloadUrl: "https://example.com/protected/animated-9" },
  "movies-nollywood": { name: "Trending Nollywood / Nigerian Movies Pack", price: 15, downloadUrl: "https://example.com/protected/nollywood" },
  "movies-zambian": { name: "Zambian Cinema Pack (6 Featured Films)", price: 15, downloadUrl: "https://example.com/protected/zambian-cinema" },
  "movies-nh-50": { name: "Nollywood & Hollywood Movies Pack (50 Movies)", price: 15, downloadUrl: "https://example.com/protected/nh-50" },
  "sw-office2024": { name: "Microsoft Office 2024 + Windows 11 Pro", price: 20, downloadUrl: "https://example.com/protected/office2024" },
  "sw-capcut-canva": { name: "CapCut Pro + Canva Pro - 1 Year", price: 20, downloadUrl: "https://example.com/protected/capcut-canva" },
  "course-forex": { name: "Learn Forex Trading Course - Beginner to Pro", price: 45, downloadUrl: "https://example.com/protected/forex" },
  "course-photoshop": { name: "Learn Graphic Design with Photoshop", price: 25, downloadUrl: "https://example.com/protected/photoshop" },
  "g9-science-papers": { name: "Grade 9 Science Papers", price: 10, downloadUrl: "https://example.com/protected/g9-science" },
  "bundle-g12-all": { name: "All Grade 12 Past Papers Mega Bundle (8 Subjects)", price: 30, downloadUrl: "https://example.com/protected/g12-all" },
  "bundle-gta5-fifa26": { name: "GTA 5 + FIFA 26 PC Combo", price: 45, downloadUrl: "https://example.com/protected/gta5-fifa26" },
  "bundle-creator-pro": { name: "Office 2024 + CapCut Pro + Canva Pro Bundle", price: 35, downloadUrl: "https://example.com/protected/creator-pro" },
  "ecz-single-paper": { name: "ECZ Past Paper PDF + Marking Scheme", price: 10, downloadUrl: "https://example.com/protected/ecz-single" },
  "cv-pro": { name: "Professional CV (24hr Service)", price: 40, downloadUrl: "https://example.com/protected/cv-pro" },
  "letter-app": { name: "Application Letter (24hr Service)", price: 25, downloadUrl: "https://example.com/protected/letter-app" },
  "letter-resign": { name: "Resignation Letter (24hr Service)", price: 25, downloadUrl: "https://example.com/protected/letter-resign" },
  "cv-bundle": { name: "CV + Application Letter (24hr Service)", price: 60, downloadUrl: "https://example.com/protected/cv-bundle" },
  "web-starter": { name: "Starter Website Package", price: 850, downloadUrl: "https://example.com/protected/web-starter" },
  "web-business": { name: "Business Website Package", price: 1800, downloadUrl: "https://example.com/protected/web-business" },
  "web-ecommerce": { name: "E-commerce Website Package", price: 3200, downloadUrl: "https://example.com/protected/web-ecommerce" }
};

const orders = new Map();
const downloadTokens = new Map();

app.use(helmet({
  contentSecurityPolicy: false // index.html sets its own CSP meta tag for CDN scripts/fonts
}));
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || true,
  methods: ["GET", "POST"]
}));
app.use(express.json({ limit: "16kb" }));

// Serve index.html and static assets from the project folder
app.use(express.static(__dirname));

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again later." }
});

function isValidZambiaPhone(phone) {
  return /^0(9[567]|7[567])\d{7}$/.test(String(phone || "").trim());
}

function signOrderPayload(payload) {
  return crypto.createHmac("sha256", SECRET).update(payload).digest("hex");
}

// 1. Create a tamper-evident pending order
app.post("/api/orders", orderLimiter, (req, res) => {
  const { items, phone, network, notes } = req.body || {};
  if (!isValidZambiaPhone(phone)) {
    return res.status(400).json({ error: "Invalid Zambian phone number." });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Order items are required." });
  }

  let totalZMW = 0;
  const normalizedItems = [];

  for (const entry of items) {
    const prod = CATALOG[entry.sku];
    const qty = parseInt(entry.qty, 10);
    if (!prod || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return res.status(400).json({ error: "Invalid product or quantity." });
    }
    totalZMW += prod.price * qty;
    normalizedItems.push({ sku: entry.sku, name: prod.name, qty, unitPrice: prod.price });
  }

  const orderId = "ZC-" + crypto.randomBytes(4).toString("hex").toUpperCase();
  const net = network === "airtel" ? "AIRTEL" : "MTN";
  const signature = signOrderPayload(`${orderId}|${totalZMW}|${phone}|${net}`);

  const order = {
    orderId,
    items: normalizedItems,
    totalZMW,
    phone,
    network: net,
    notes: String(notes || "").slice(0, 400),
    status: "PENDING_PAYMENT",
    signature,
    createdAt: new Date().toISOString()
  };

  orders.set(orderId, order);
  return res.status(201).json({ orderId, totalZMW, network: net, status: order.status, signature });
});

// 2. Admin endpoint to list recent orders (verify incoming MoMo payments)
app.get("/api/admin/orders", (req, res) => {
  const adminKey = req.headers["x-admin-key"];
  if (adminKey !== ADMIN_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  return res.json({ orders: Array.from(orders.values()).reverse() });
});

// 3. Admin endpoint to mark an order PAID & generate a short-lived download token
app.post("/api/orders/:orderId/verify-payment", (req, res) => {
  const adminKey = req.headers["x-admin-key"];
  if (adminKey !== ADMIN_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const order = orders.get(req.params.orderId);
  if (!order) return res.status(404).json({ error: "Order not found" });

  order.status = "PAID";
  const token = crypto.randomBytes(24).toString("hex");
  downloadTokens.set(token, {
    orderId: order.orderId,
    items: order.items,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    usesLeft: 3
  });

  return res.json({
    status: "PAID",
    orderId: order.orderId,
    downloadToken: token,
    downloadEndpoint: `/api/downloads/${token}`
  });
});

// 4. Customer exchanges valid paid token for protected download links
app.get("/api/downloads/:token", (req, res) => {
  const record = downloadTokens.get(req.params.token);
  if (!record || Date.now() > record.expiresAt || record.usesLeft <= 0) {
    return res.status(403).json({ error: "Invalid or expired download token." });
  }

  record.usesLeft -= 1;
  const links = record.items.map(i => ({
    name: i.name,
    url: CATALOG[i.sku]?.downloadUrl || null
  }));

  return res.json({ orderId: record.orderId, remainingUses: record.usesLeft, links });
});

app.listen(PORT, () => {
  console.log(`Zedclick secure store running at http://localhost:${PORT}`);
});
