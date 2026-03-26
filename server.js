const express = require("express");
const cors = require("cors");
const QRCode = require("qrcode");
const sqlite3 = require("sqlite3").verbose();
const multer = require("multer");
const { v4: uuidv4 } = require("uuid");
const path = require("path");
const fs = require("fs");
require("dotenv").config();
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_TEXT_LENGTH = parseInt(process.env.MAX_TEXT_LENGTH) || 2953;
const NODE_ENV = process.env.NODE_ENV || "development";

// Rate limiting middleware
const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW) * 60 * 1000 || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: "Too many requests, please try again later.",
});

// CORS configuration
const corsOptions = {
  origin: NODE_ENV === "production" ? ["http://localhost:3000"] : "*",
  optionsSuccessStatus: 200,
};

// Middleware
app.use(cors(corsOptions));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.static(".")); // Serve static files (index.html, etc.)
app.use("/api/", apiLimiter); // Apply rate limiting to API routes

// Configure multer for logo uploads with validation
const fileFilter = (req, file, cb) => {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/gif', 'image/svg+xml', 'image/webp'];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only image files are allowed.'));
  }
};

const upload = multer({
  dest: "uploads/logos/",
  limits: { 
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024 // 5MB max
  },
  fileFilter: fileFilter,
});

// Ensure uploads directory exists
if (!fs.existsSync("uploads/logos")) {
  fs.mkdirSync("uploads/logos", { recursive: true });
}

// Database setup
const db = new sqlite3.Database("qrcodes.db", (err) => {
  if (err) {
    console.error("Error opening database:", err.message);
  } else {
    console.log("Connected to SQLite database.");
    // Create tables
    db.run(`
      CREATE TABLE IF NOT EXISTS qrcodes (
        id TEXT PRIMARY KEY,
        text TEXT NOT NULL,
        size INTEGER,
        ecc TEXT,
        margin INTEGER,
        fg_color TEXT,
        bg_color TEXT,
        transparent_bg INTEGER DEFAULT 0,
        logo_url TEXT,
        logo_scale INTEGER,
        logo_pad INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        views INTEGER DEFAULT 0
      )
    `);
    db.run(`
      CREATE TABLE IF NOT EXISTS qr_history (
        id TEXT PRIMARY KEY,
        qrcode_id TEXT,
        ip_address TEXT,
        user_agent TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (qrcode_id) REFERENCES qrcodes(id)
      )
    `);
  }
});

// Input validation helper
function validateQRInput(text) {
  if (!text || typeof text !== 'string') {
    return { valid: false, error: "Text is required" };
  }
  
  text = text.trim();
  if (text.length === 0) {
    return { valid: false, error: "Text cannot be empty" };
  }
  
  if (text.length > MAX_TEXT_LENGTH) {
    return { valid: false, error: `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters` };
  }
  
  return { valid: true };
}

// API Routes

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "QR Code Generator API is running" });
});

// Generate QR code (returns data URL)
app.post("/api/generate", async (req, res) => {
  try {
    const {
      text,
      size = 256,
      ecc = "M",
      margin = 2,
      fgColor = "#111827",
      bgColor = "#ffffff",
      transparentBg = false,
      logoDataUrl,
      logoScale = 20,
      logoPad = true,
    } = req.body;

    // Validate input
    const validation = validateQRInput(text);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const options = {
      errorCorrectionLevel: ecc,
      width: size,
      margin: margin,
      color: {
        dark: fgColor,
        light: transparentBg ? "#00000000" : bgColor, // Transparent if enabled
      },
    };

    // Generate QR code as data URL
    const dataUrl = await QRCode.toDataURL(text, options);

    res.json({
      success: true,
      dataUrl,
      options: {
        text,
        size,
        ecc,
        margin,
        fgColor,
        bgColor,
        transparentBg,
      },
    });
  } catch (error) {
    console.error("Error generating QR code:", error);
    res.status(500).json({ error: "Failed to generate QR code", details: error.message });
  }
});

// Generate QR code as SVG
app.post("/api/generate/svg", async (req, res) => {
  try {
    const {
      text,
      size = 256,
      ecc = "M",
      margin = 2,
      fgColor = "#111827",
      bgColor = "#ffffff",
      transparentBg = false,
    } = req.body;

    // Validate input
    const validation = validateQRInput(text);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const options = {
      type: "svg",
      errorCorrectionLevel: ecc,
      width: size,
      margin: margin,
      color: {
        dark: fgColor,
        light: transparentBg ? "#00000000" : bgColor,
      },
    };

    const svg = await QRCode.toString(text, options);

    res.setHeader("Content-Type", "image/svg+xml");
    res.send(svg);
  } catch (error) {
    console.error("Error generating SVG:", error);
    res.status(500).json({ error: "Failed to generate SVG", details: error.message });
  }
});

// Save QR code to database
app.post("/api/save", async (req, res) => {
  try {
    const {
      text,
      size = 256,
      ecc = "M",
      margin = 2,
      fgColor = "#111827",
      bgColor = "#ffffff",
      transparentBg = false,
      logoUrl,
      logoScale = 20,
      logoPad = true,
    } = req.body;

    // Validate input
    const validation = validateQRInput(text);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const id = uuidv4();
    const ipAddress = req.ip || req.connection.remoteAddress;

    db.run(
      `INSERT INTO qrcodes (id, text, size, ecc, margin, fg_color, bg_color, transparent_bg, logo_url, logo_scale, logo_pad)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, text, size, ecc, margin, fgColor, bgColor, transparentBg ? 1 : 0, logoUrl || null, logoScale, logoPad ? 1 : 0],
      function (err) {
        if (err) {
          console.error("Error saving QR code:", err);
          return res.status(500).json({ error: "Failed to save QR code" });
        }

        // Log history
        db.run(
          `INSERT INTO qr_history (id, qrcode_id, ip_address, user_agent) VALUES (?, ?, ?, ?)`,
          [uuidv4(), id, ipAddress, req.get("user-agent") || ""]
        );

        res.json({
          success: true,
          id,
          shareUrl: `/qr/${id}`,
        });
      }
    );
  } catch (error) {
    console.error("Error saving QR code:", error);
    res.status(500).json({ error: "Failed to save QR code", details: error.message });
  }
});

// Get QR code by ID
app.get("/api/qr/:id", (req, res) => {
  const { id } = req.params;

  db.get(`SELECT * FROM qrcodes WHERE id = ?`, [id], (err, row) => {
    if (err) {
      console.error("Error fetching QR code:", err);
      return res.status(500).json({ error: "Database error" });
    }

    if (!row) {
      return res.status(404).json({ error: "QR code not found" });
    }

    // Increment views
    db.run(`UPDATE qrcodes SET views = views + 1 WHERE id = ?`, [id]);

    res.json({
      success: true,
      qrcode: {
        id: row.id,
        text: row.text,
        size: row.size,
        ecc: row.ecc,
        margin: row.margin,
        fgColor: row.fg_color,
        bgColor: row.bg_color,
        transparentBg: row.transparent_bg === 1,
        logoUrl: row.logo_url,
        logoScale: row.logo_scale,
        logoPad: row.logo_pad === 1,
        createdAt: row.created_at,
        views: row.views,
      },
    });
  });
});

// Get QR code history (recently generated)
app.get("/api/history", (req, res) => {
  const limit = parseInt(req.query.limit) || 20;

  db.all(
    `SELECT * FROM qrcodes ORDER BY created_at DESC LIMIT ?`,
    [limit],
    (err, rows) => {
      if (err) {
        console.error("Error fetching history:", err);
        return res.status(500).json({ error: "Database error" });
      }

      res.json({
        success: true,
        qrcodes: rows.map((row) => ({
          id: row.id,
          text: row.text.substring(0, 50) + (row.text.length > 50 ? "..." : ""),
          size: row.size,
          createdAt: row.created_at,
          views: row.views,
        })),
      });
    }
  );
});

// Delete QR code
app.delete("/api/qr/:id", (req, res) => {
  const { id } = req.params;

  db.run(`DELETE FROM qrcodes WHERE id = ?`, [id], function (err) {
    if (err) {
      console.error("Error deleting QR code:", err);
      return res.status(500).json({ error: "Failed to delete QR code" });
    }

    if (this.changes === 0) {
      return res.status(404).json({ error: "QR code not found" });
    }

    res.json({ success: true, message: "QR code deleted" });
  });
});

// Upload logo
app.post("/api/upload/logo", upload.single("logo"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const fileUrl = `/uploads/logos/${req.file.filename}`;
  res.json({
    success: true,
    url: fileUrl,
    filename: req.file.filename,
  });
});

// Serve uploaded logos
app.use("/uploads", express.static("uploads"));

// Serve QR code page (for sharing)
app.get("/qr/:id", (req, res) => {
  res.sendFile(path.join(__dirname, "qr-viewer.html"));
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📱 API available at http://localhost:${PORT}/api`);
});

// Graceful shutdown
process.on("SIGINT", () => {
  db.close((err) => {
    if (err) {
      console.error(err.message);
    }
    console.log("Database connection closed.");
    process.exit(0);
  });
});
