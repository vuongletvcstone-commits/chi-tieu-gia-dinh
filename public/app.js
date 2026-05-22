// ── Danh mục ──────────────────────────────────────────────────
const DANH_MUC_CHI = [
  { id: "anUong",    emoji: "🍜", ten: "Ăn uống" },
  { id: "chợ",      emoji: "🛒", ten: "Chợ/SThị" },
  { id: "hocPhi",   emoji: "🎒", ten: "Học phí" },
  { id: "yTe",      emoji: "🏥", ten: "Y tế" },
  { id: "xang",     emoji: "⛽", ten: "Xăng xe" },
  { id: "dienNuoc", emoji: "💡", ten: "Điện nước" },
  { id: "muaSam",   emoji: "🛍️", ten: "Mua sắm" },
  { id: "giaiTri",  emoji: "🎉", ten: "Giải trí" },
  { id: "duLich",   emoji: "✈️", ten: "Du lịch" },
  { id: "chuyenKhoan", emoji: "💳", ten: "CK/Nợ" },
  { id: "khac",     emoji: "📦", ten: "Khác" },
];

const DANH_MUC_THU = [
  { id: "luong",    emoji: "💼", ten: "Lương" },
  { id: "kinh_doanh", emoji: "🏪", ten: "KD đá" },
  { id: "thuong",   emoji: "🎁", ten: "Thưởng" },
  { id: "dauTu",    emoji: "📈", ten: "Đầu tư" },
  { id: "vay",      emoji: "🤝", ten: "Vay/Nợ" },
  { id: "khacThu",  emoji: "💰", ten: "Khác" },
];

// ── State ──────────────────────────────────────────────────────
let currentType = "chi";
let currentCat = null;
let currentPerson = "Vương";
let allData = { giaoDich: [], nganSach: {}, thanhVien: ["Vương", "Vợ"] };
let chartDanhMuc = null;
let chartNgay = null;

// ── Khởi tạo ──────────────────────────────────────────────────
async function init() {
  setDefaultDate();
  await loadData();
  renderCatGrid();
  renderHome();
  renderLichSu();
  fillThangSelects();
  renderBaoCao();
  renderNganSach();
}

async function loadData() {
  try {
    const res = await fetch("/api/data");
    allData = await res.json();
  } catch (e) {
    console.error("Lỗi load data:", e);
  }
}

function setDefaultDate() {
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById("input-ngay").value = today;
}

// ── Tab navigation ─────────────────────────────────────────────
function showTab(name) {
  document.querySelectorAll(".tab-content").forEach(el => el.classList.remove("active"));
  document.querySelectorAll(".tab").forEach(el => el.classList.remove("active"));
  document.getElementById(`tab-${name}`).classList.add("active");
  event.currentTarget.classList.add("active");

  if (name === "baocao") renderBaoCao();
  if (name === "home") renderHome();
  if (name === "lichsu") renderLichSu();
}

// ── Format tiền ───────────────────────────────────────────────
function formatTien(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1) + "M ₫";
  if (n >= 1000) return Math.round(n / 1000) + "K ₫";
  return n + " ₫";
}

function formatTienFull(n) {
  return n.toLocaleString("vi-VN") + " ₫";
}

// ── Tháng hiện tại ────────────────────────────────────────────
function thangHienTai() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function locTheoThang(thang) {
  return allData.giaoDich.filter(g => g.ngay && g.ngay.startsWith(thang));
}

// ── Tab HOME ──────────────────────────────────────────────────
function renderHome() {
  const thang = thangHienTai();
  const gdThang = locTheoThang(thang);

  let thu = 0, chi = 0;
  gdThang.forEach(g => {
    if (g.loai === "thu") thu += g.soTien;
    else chi += g.soTien;
  });

  document.getElementById("total-thu").textContent = formatTien(thu);
  document.getElementById("total-chi").textContent = formatTien(chi);
  const conlai = thu - chi;
  const elConlai = document.getElementById("total-conlai");
  elConlai.textContent = formatTien(Math.abs(conlai));
  elConlai.style.color = conlai >= 0 ? "#22c55e" : "#ef4444";

  // Giao dịch hôm nay
  const today = new Date().toISOString().slice(0, 10);
  const gdHomNay = allData.giaoDich.filter(g => g.ngay === today);
  const listEl = document.getElementById("list-homnay");
  if (gdHomNay.length === 0) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div>Chưa có giao dịch hôm nay</div>`;
  } else {
    listEl.innerHTML = gdHomNay.slice(0, 5).map(g => renderGDItem(g)).join("");
  }

  // Budget bars
  renderBudgetBars(gdThang);
}

function renderBudgetBars(gdThang) {
  const ns = allData.nganSach || {};
  const el = document.getElementById("budget-bars");
  const cats = DANH_MUC_CHI.filter(c => ns[c.id] > 0);

  if (cats.length === 0) {
    el.innerHTML = `<div class="empty-state" style="padding:20px"><div class="empty-icon">🎯</div>Chưa đặt ngân sách. Vào tab 🎯 để cài đặt!</div>`;
    return;
  }

  const spent = {};
  gdThang.filter(g => g.loai === "chi").forEach(g => {
    spent[g.danhMuc] = (spent[g.danhMuc] || 0) + g.soTien;
  });

  el.innerHTML = cats.map(c => {
    const limit = ns[c.id] || 0;
    const use = spent[c.id] || 0;
    const pct = limit > 0 ? Math.min((use / limit) * 100, 100) : 0;
    const cls = pct >= 100 ? "over" : pct >= 80 ? "warn" : "ok";
    return `
      <div class="budget-bar-item">
        <div class="budget-bar-header">
          <span class="budget-bar-label">${c.emoji} ${c.ten}</span>
          <span class="budget-bar-nums">${formatTien(use)} / ${formatTien(limit)}</span>
        </div>
        <div class="budget-bar-track">
          <div class="budget-bar-fill ${cls}" style="width:${pct}%"></div>
        </div>
      </div>`;
  }).join("");
}

// ── Render 1 giao dịch ────────────────────────────────────────
function renderGDItem(g) {
  const cats = g.loai === "chi" ? DANH_MUC_CHI : DANH_MUC_THU;
  const cat = cats.find(c => c.id === g.danhMuc) || { emoji: "💰", ten: g.danhMuc };
  const sign = g.loai === "chi" ? "-" : "+";
  const ghiChu = g.ghiChu ? `· ${g.ghiChu}` : "";
  const nguoi = g.nguoi ? `${g.nguoi}` : "";

  return `
    <div class="gd-item">
      <div class="gd-icon ${g.loai}">${cat.emoji}</div>
      <div class="gd-info">
        <div class="gd-cat">${cat.ten}</div>
        <div class="gd-meta">${g.ngay} · ${nguoi} ${ghiChu}</div>
      </div>
      <div class="gd-right">
        <div class="gd-amount ${g.loai}">${sign}${formatTien(g.soTien)}</div>
        <button class="gd-delete" onclick="xoaGD('${g.id}')">🗑️</button>
      </div>
    </div>`;
}

// ── THÊM GIAO DỊCH ────────────────────────────────────────────
function setType(type) {
  currentType = type;
  currentCat = null;

  document.getElementById("btn-chi").className = "type-btn" + (type === "chi" ? " active chi" : "");
  document.getElementById("btn-thu").className = "type-btn" + (type === "thu" ? " active thu" : "");

  renderCatGrid();
}

function renderCatGrid() {
  const cats = currentType === "chi" ? DANH_MUC_CHI : DANH_MUC_THU;
  const grid = document.getElementById("cat-grid");
  grid.innerHTML = cats.map(c => `
    <button class="cat-btn ${currentCat === c.id ? "active" : ""}" onclick="selectCat('${c.id}')">
      <span class="cat-emoji">${c.emoji}</span>
      <span class="cat-name">${c.ten}</span>
    </button>`).join("");
}

function selectCat(id) {
  currentCat = id;
  renderCatGrid();
}

function setAmount(n) {
  document.getElementById("input-sotien").value = n;
}

function setPerson(name) {
  currentPerson = name;
  document.getElementById("btn-vuong").className = "person-btn" + (name === "Vương" ? " active" : "");
  document.getElementById("btn-vo").className = "person-btn" + (name === "Vợ" ? " active" : "");
}

async function themGiaoDich() {
  const soTien = parseInt(document.getElementById("input-sotien").value);
  const ngay = document.getElementById("input-ngay").value;
  const ghiChu = document.getElementById("input-ghichu").value.trim();

  if (!soTien || soTien <= 0) { alert("Nhập số tiền đi bạn! 💰"); return; }
  if (!currentCat) { alert("Chọn danh mục nhé! 📂"); return; }
  if (!ngay) { alert("Chọn ngày nhé! 📅"); return; }

  const gd = {
    loai: currentType,
    soTien,
    danhMuc: currentCat,
    nguoi: currentPerson,
    ghiChu,
    ngay,
  };

  try {
    const res = await fetch("/api/giaodich", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(gd),
    });
    const result = await res.json();
    if (result.ok) {
      // Reset form
      document.getElementById("input-sotien").value = "";
      document.getElementById("input-ghichu").value = "";
      currentCat = null;
      renderCatGrid();

      await loadData();
      renderHome();
      renderLichSu();

      // Thông báo và chuyển về home
      showToast("✅ Đã lưu giao dịch!");
      showTabByName("home");
    }
  } catch (e) {
    alert("Lỗi lưu: " + e.message);
  }
}

function showTabByName(name) {
  document.querySelectorAll(".tab-content").forEach(el => el.classList.remove("active"));
  document.getElementById(`tab-${name}`).classList.add("active");
  document.querySelectorAll(".tab").forEach((el, i) => {
    el.classList.toggle("active", ["home","them","lichsu","baocao","nganSach"][i] === name);
  });
}

function showToast(msg) {
  const t = document.createElement("div");
  t.textContent = msg;
  Object.assign(t.style, {
    position: "fixed", top: "20px", left: "50%", transform: "translateX(-50%)",
    background: "#22c55e", color: "#fff", padding: "10px 20px",
    borderRadius: "20px", fontWeight: "600", zIndex: "9999",
    boxShadow: "0 4px 12px rgba(0,0,0,.2)", fontSize: "14px"
  });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

// ── XOÁ GIAO DỊCH ─────────────────────────────────────────────
async function xoaGD(id) {
  if (!confirm("Xoá giao dịch này?")) return;
  await fetch(`/api/giaodich/${id}`, { method: "DELETE" });
  await loadData();
  renderHome();
  renderLichSu();
  showToast("🗑️ Đã xoá giao dịch");
}

// ── TAB LỊCH SỬ ───────────────────────────────────────────────
function fillThangSelects() {
  const thangNow = thangHienTai();
  const options = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = `Tháng ${d.getMonth() + 1}/${d.getFullYear()}`;
    options.push(`<option value="${val}" ${val === thangNow ? "selected" : ""}>${label}</option>`);
  }
  document.getElementById("filter-thang").innerHTML = options.join("");
  document.getElementById("bc-thang").innerHTML = options.join("");
}

function renderLichSu() {
  const thang = document.getElementById("filter-thang").value;
  const nguoi = document.getElementById("filter-nguoi").value;

  let gds = locTheoThang(thang);
  if (nguoi) gds = gds.filter(g => g.nguoi === nguoi);

  const listEl = document.getElementById("list-lichsu");
  if (gds.length === 0) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div>Không có giao dịch nào</div>`;
    return;
  }

  // Nhóm theo ngày
  const grouped = {};
  gds.forEach(g => {
    if (!grouped[g.ngay]) grouped[g.ngay] = [];
    grouped[g.ngay].push(g);
  });

  const days = Object.keys(grouped).sort((a, b) => b.localeCompare(a));
  listEl.innerHTML = days.map(ngay => {
    const [y, m, d] = ngay.split("-");
    const dateLabel = `${parseInt(d)}/${parseInt(m)}`;
    return `
      <div class="section-title" style="margin-top:14px">${dateLabel}</div>
      ${grouped[ngay].map(g => renderGDItem(g)).join("")}`;
  }).join("");
}

// ── TAB BÁO CÁO ───────────────────────────────────────────────
function renderBaoCao() {
  const thang = document.getElementById("bc-thang").value;
  const gds = locTheoThang(thang);

  renderChartDanhMuc(gds);
  renderChartNgay(gds, thang);
  renderBCTheoNguoi(gds);
}

function renderChartDanhMuc(gds) {
  const chi = gds.filter(g => g.loai === "chi");
  const spent = {};
  chi.forEach(g => { spent[g.danhMuc] = (spent[g.danhMuc] || 0) + g.soTien; });

  const cats = Object.keys(spent);
  if (cats.length === 0) {
    if (chartDanhMuc) { chartDanhMuc.destroy(); chartDanhMuc = null; }
    return;
  }

  const labels = cats.map(id => {
    const c = DANH_MUC_CHI.find(x => x.id === id);
    return c ? `${c.emoji} ${c.ten}` : id;
  });
  const values = cats.map(id => spent[id]);
  const colors = ["#6c63ff","#ef4444","#22c55e","#f59e0b","#3b82f6","#ec4899","#14b8a6","#f97316","#8b5cf6","#06b6d4","#84cc16"];

  const ctx = document.getElementById("chart-danhmuc").getContext("2d");
  if (chartDanhMuc) chartDanhMuc.destroy();
  chartDanhMuc = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{ data: values, backgroundColor: colors.slice(0, cats.length), borderWidth: 2 }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "bottom", labels: { font: { size: 11 }, padding: 10 } },
        tooltip: {
          callbacks: {
            label: ctx => ` ${formatTienFull(ctx.raw)}`
          }
        }
      }
    }
  });
}

function renderChartNgay(gds, thang) {
  // Lấy tất cả ngày trong tháng có giao dịch
  const [y, m] = thang.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const labels = [];
  const thuData = [], chiData = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${thang}-${String(d).padStart(2, "0")}`;
    const dayGDs = gds.filter(g => g.ngay === key);
    const thu = dayGDs.filter(g => g.loai === "thu").reduce((s, g) => s + g.soTien, 0);
    const chi = dayGDs.filter(g => g.loai === "chi").reduce((s, g) => s + g.soTien, 0);
    if (thu > 0 || chi > 0) {
      labels.push(`${d}/${m}`);
      thuData.push(thu);
      chiData.push(chi);
    }
  }

  const ctx = document.getElementById("chart-ngay").getContext("2d");
  if (chartNgay) chartNgay.destroy();

  if (labels.length === 0) return;

  chartNgay = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Thu", data: thuData, backgroundColor: "#22c55e88", borderColor: "#22c55e", borderWidth: 1.5 },
        { label: "Chi", data: chiData, backgroundColor: "#ef444488", borderColor: "#ef4444", borderWidth: 1.5 },
      ]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "bottom" },
        tooltip: { callbacks: { label: ctx => ` ${formatTienFull(ctx.raw)}` } }
      },
      scales: {
        y: {
          ticks: {
            callback: v => formatTien(v)
          }
        }
      }
    }
  });
}

function renderBCTheoNguoi(gds) {
  const el = document.getElementById("bc-theo-nguoi");
  const nguois = ["Vương", "Vợ"];

  el.innerHTML = nguois.map(nguoi => {
    const gdNguoi = gds.filter(g => g.nguoi === nguoi && g.loai === "chi");
    if (gdNguoi.length === 0) return "";

    const spent = {};
    gdNguoi.forEach(g => { spent[g.danhMuc] = (spent[g.danhMuc] || 0) + g.soTien; });
    const total = Object.values(spent).reduce((a, b) => a + b, 0);

    const rows = Object.entries(spent)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, val]) => {
        const c = DANH_MUC_CHI.find(x => x.id === id) || { emoji: "📦", ten: id };
        return `
          <div class="bc-nguoi-row">
            <span>${c.emoji} ${c.ten}</span>
            <span>${formatTien(val)}</span>
          </div>`;
      }).join("");

    return `
      <div class="bc-nguoi-card">
        <div class="bc-nguoi-title">${nguoi === "Vương" ? "👨" : "👩"} ${nguoi} — Tổng chi: ${formatTien(total)}</div>
        ${rows}
      </div>`;
  }).join("");
}

// ── TAB NGÂN SÁCH ─────────────────────────────────────────────
function renderNganSach() {
  const ns = allData.nganSach || {};
  const el = document.getElementById("ns-list");
  el.innerHTML = DANH_MUC_CHI.map(c => `
    <div class="ns-item">
      <span class="ns-emoji">${c.emoji}</span>
      <span class="ns-label">${c.ten}</span>
      <input class="ns-input" type="number" id="ns-${c.id}"
        value="${ns[c.id] || ""}" placeholder="0 ₫" min="0">
    </div>`).join("");
}

async function luuNganSach() {
  const ns = {};
  DANH_MUC_CHI.forEach(c => {
    const val = parseInt(document.getElementById(`ns-${c.id}`).value);
    if (val > 0) ns[c.id] = val;
  });

  await fetch("/api/nganSach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ns),
  });

  allData.nganSach = ns;
  renderHome();
  showToast("💾 Đã lưu ngân sách!");
}

// ── SCAN ẢNH HÓA ĐƠN ─────────────────────────────────────────
async function scanAnh(input) {
  const file = input.files[0];
  if (!file) return;

  const statusEl = document.getElementById("scan-status");
  statusEl.textContent = "⏳ Đang phân tích ảnh...";
  statusEl.style.color = "#6c63ff";

  try {
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result.split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const res = await fetch("/api/scan-anh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: base64, mediaType: file.type }),
    });

    const result = await res.json();
    if (!result.ok) throw new Error(result.error);

    const { soTien, danhMuc, ghiChu, ngay } = result.data;

    if (soTien > 0) document.getElementById("input-sotien").value = soTien;
    if (danhMuc) { currentCat = danhMuc; renderCatGrid(); }
    if (ghiChu) document.getElementById("input-ghichu").value = ghiChu;
    if (ngay) document.getElementById("input-ngay").value = ngay;

    setType("chi");

    statusEl.textContent = "✅ Đã điền thông tin từ ảnh! Kiểm tra lại rồi lưu nhé.";
    statusEl.style.color = "#22c55e";
  } catch (e) {
    statusEl.textContent = "❌ Không đọc được: " + e.message;
    statusEl.style.color = "#ef4444";
  }

  input.value = "";
}

// ── Start ──────────────────────────────────────────────────────
init();
