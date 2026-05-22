require("dotenv").config();
const http = require("http");
const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");

const PORT = process.env.PORT || 3001;
const USE_DB = !!process.env.DATABASE_URL;
const DATA_FILE = path.join(__dirname, "data", "chitieu.json");

let pool = null;
if (USE_DB) {
  const { Pool } = require("pg");
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
}

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "application/javascript",
};

// ── DB init ──────────────────────────────────────────────────────
async function initDB() {
  if (!USE_DB) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS giao_dich (
      id TEXT PRIMARY KEY,
      loai TEXT NOT NULL,
      so_tien BIGINT NOT NULL,
      danh_muc TEXT,
      nguoi TEXT,
      ghi_chu TEXT,
      ngay TEXT,
      thoi_gian TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL DEFAULT '{}'
    );
    INSERT INTO settings (key, value) VALUES ('nganSach', '{}') ON CONFLICT DO NOTHING;
    INSERT INTO settings (key, value) VALUES ('thanhVien', '["Vương", "Vợ"]') ON CONFLICT DO NOTHING;
  `);
}

// ── File fallback (local dev) ─────────────────────────────────────
function ensureDataFile() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({
      giaoDich: [], nganSach: {}, thanhVien: ["Vương", "Vợ"]
    }, null, 2));
  }
}

function loadFile() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
}

function saveFile(data) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ── DB data access ────────────────────────────────────────────────
async function getDataDB() {
  const [gdRes, nsRes, tvRes] = await Promise.all([
    pool.query("SELECT * FROM giao_dich ORDER BY thoi_gian DESC NULLS LAST"),
    pool.query("SELECT value FROM settings WHERE key = 'nganSach'"),
    pool.query("SELECT value FROM settings WHERE key = 'thanhVien'"),
  ]);
  return {
    giaoDich: gdRes.rows.map(r => ({
      id: r.id, loai: r.loai, soTien: Number(r.so_tien),
      danhMuc: r.danh_muc, nguoi: r.nguoi, ghiChu: r.ghi_chu,
      ngay: r.ngay, thoiGian: r.thoi_gian,
    })),
    nganSach: nsRes.rows[0]?.value || {},
    thanhVien: tvRes.rows[0]?.value || ["Vương", "Vợ"],
  };
}

async function getData() {
  return USE_DB ? getDataDB() : loadFile();
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", c => body += c);
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

// ── Server ────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  try {
    // GET /api/data
    if (req.method === "GET" && url.pathname === "/api/data") {
      const data = await getData();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(data));
      return;
    }

    // POST /api/giaodich
    if (req.method === "POST" && url.pathname === "/api/giaodich") {
      const body = await readBody(req);
      const gd = JSON.parse(body);
      gd.id = Date.now().toString();
      gd.thoiGian = new Date().toISOString();

      if (USE_DB) {
        await pool.query(
          "INSERT INTO giao_dich (id, loai, so_tien, danh_muc, nguoi, ghi_chu, ngay, thoi_gian) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
          [gd.id, gd.loai, gd.soTien, gd.danhMuc, gd.nguoi || null, gd.ghiChu || null, gd.ngay, gd.thoiGian]
        );
      } else {
        const data = loadFile();
        data.giaoDich.unshift(gd);
        saveFile(data);
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, id: gd.id }));
      return;
    }

    // DELETE /api/giaodich/:id
    if (req.method === "DELETE" && url.pathname.startsWith("/api/giaodich/")) {
      const id = url.pathname.split("/").pop();
      if (USE_DB) {
        await pool.query("DELETE FROM giao_dich WHERE id = $1", [id]);
      } else {
        const data = loadFile();
        data.giaoDich = data.giaoDich.filter(g => g.id !== id);
        saveFile(data);
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    // POST /api/nganSach
    if (req.method === "POST" && url.pathname === "/api/nganSach") {
      const body = await readBody(req);
      if (USE_DB) {
        await pool.query(
          "INSERT INTO settings (key, value) VALUES ('nganSach', $1) ON CONFLICT (key) DO UPDATE SET value = $1",
          [body]
        );
      } else {
        const data = loadFile();
        data.nganSach = JSON.parse(body);
        saveFile(data);
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    // POST /api/scan-anh — Claude đọc ảnh hóa đơn
    if (req.method === "POST" && url.pathname === "/api/scan-anh") {
      if (!process.env.ANTHROPIC_API_KEY) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "Chưa cấu hình ANTHROPIC_API_KEY" }));
        return;
      }

      const body = await readBody(req);
      const { imageBase64, mediaType } = JSON.parse(body);

      const message = await anthropic.messages.create({
        model: "claude-sonnet-4-6",
        max_tokens: 512,
        messages: [{
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mediaType || "image/jpeg", data: imageBase64 },
            },
            {
              type: "text",
              text: `Phân tích ảnh hóa đơn/chi tiêu này. Trả về JSON với các trường:
- soTien: số tiền (chỉ số nguyên VND, không có đơn vị)
- danhMuc: một trong [anUong, cho, hocPhi, yTe, xang, dienNuoc, muaSam, giaiTri, duLich, chuyenKhoan, khac]
- ghiChu: tên cửa hàng hoặc loại hàng ngắn gọn
- ngay: ngày giao dịch YYYY-MM-DD (null nếu không rõ)

Chỉ trả về JSON thuần, không markdown, không giải thích.`
            }
          ]
        }]
      });

      let result;
      try {
        result = JSON.parse(message.content[0].text.trim());
      } catch {
        result = { soTien: 0, danhMuc: "khac", ghiChu: message.content[0].text.slice(0, 100), ngay: null };
      }

      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, data: result }));
      return;
    }

    // Static files
    let filePath = url.pathname === "/" ? "/index.html" : url.pathname;
    filePath = path.join(__dirname, "public", filePath);
    const ext = path.extname(filePath);

    fs.readFile(filePath, (err, data) => {
      if (err) { res.writeHead(404); res.end("Not found"); return; }
      res.writeHead(200, { "Content-Type": MIME[ext] || "text/plain" });
      res.end(data);
    });

  } catch (err) {
    console.error(err);
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
});

initDB()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`💰 Chi Tiêu Gia Đình: http://localhost:${PORT}`);
      console.log(`📊 Mode: ${USE_DB ? "PostgreSQL" : "File local"}`);
    });
  })
  .catch(err => {
    console.error("Startup failed:", err);
    process.exit(1);
  });
