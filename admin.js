/**
 * منطق لوحة التحكم والمحاسبة - محل شببلك | SHABABLIK
 */

const { API_URL, STORAGE_KEYS, IMAGE_COMPRESS } = window.STORE_CONFIG;
const ADMIN_SESSION_KEY = 'shabablik_admin_session';

const adminState = {
  settings: {},
  categories: [],
  products: [],
  variants: [],
  orders: [],
  orderItems: [],
  repairs: [],
  purchases: [],
  expenses: [],
  debts: [],
  customers: [],
  linkedCustomerId: '',
  editingProductId: null
};

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  document.getElementById('themeToggleBtn').addEventListener('click', toggleTheme);
  const saved = getAdminCreds();
  if (saved && saved.token) {
    document.getElementById('adminLoginGate').classList.remove('open');
    applyRoleVisibility(saved.role || 'مدير');
    loadDashboardData();
  }
});

function getAdminCreds() {
  try { return JSON.parse(sessionStorage.getItem(ADMIN_SESSION_KEY)) || null; } catch (e) { return null; }
}

function getRate() {
  const r = Number(adminState.settings['سعر الصرف الحالي']);
  return r > 0 ? r : 1;
}

function toggleSection(id) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('hidden');
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  document.getElementById('themeToggleBtn').textContent = saved === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(STORAGE_KEYS.THEME, next);
  document.getElementById('themeToggleBtn').textContent = next === 'dark' ? '☀️' : '🌙';
}

async function doAdminLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const pass = document.getElementById('loginPass').value.trim();
  if (!email || !pass) { showToast('أدخل الإيميل وكلمة المرور'); return; }

  const btn = document.getElementById('loginBtn');
  btn.disabled = true;
  btn.textContent = 'جاري التحقق...';
  try {
    const res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'adminLogin', email, pass }) });
    const data = await res.json();
    if (!data.success) { showToast(data.message || 'بيانات الدخول غير صحيحة'); return; }

    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ token: data.token, name: data.admin.name, role: data.admin.role }));
    document.getElementById('adminLoginGate').classList.remove('open');
    applyRoleVisibility(data.admin.role);
    loadDashboardData();
  } catch (e) {
    showToast('تعذر الاتصال بالخادم');
  } finally {
    btn.disabled = false;
    btn.textContent = 'دخول';
  }
}

async function doAdminLogout() {
  const creds = getAdminCreds();
  if (creds && creds.token) {
    try { await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'adminLogout', token: creds.token }) }); } catch (e) {}
  }
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  location.reload();
}

function applyRoleVisibility(role) {
  document.getElementById('adminRoleLabel').textContent = `الصلاحية: ${role}`;
  const isManager = role === 'مدير';
  const isTechOnly = role === 'فني صيانة';

  document.querySelector('[data-atab="accounting"]').classList.toggle('hidden', !isManager);
  document.querySelector('[data-atab="settings"]').classList.toggle('hidden', !isManager);
  document.querySelector('[data-atab="orders"]').classList.toggle('hidden', isTechOnly);
  document.querySelector('[data-atab="products"]').classList.toggle('hidden', isTechOnly);

  if (isTechOnly) switchAdminTab('repair');
  else if (!isManager) switchAdminTab('products');
}

function switchAdminTab(tab) {
  document.querySelectorAll('.admin-section').forEach(s => s.classList.add('hidden'));
  document.getElementById(`atab-${tab}`).classList.remove('hidden');
  document.querySelectorAll('[data-atab]').forEach(b => {
    const active = b.dataset.atab === tab;
    b.className = `btn ${active ? 'btn-blue' : 'btn-outline'}`;
  });
}

async function loadDashboardData() {
  const creds = getAdminCreds();
  if (!creds || !creds.token) return;
  try {
    const url = `${API_URL}?action=getAdminDashboard&token=${encodeURIComponent(creds.token)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data.success) {
      if (data.unauthorized) doAdminLogout();
      else showToast(data.message || 'تعذر تحميل البيانات');
      return;
    }
    Object.assign(adminState, data);
    document.getElementById('sExchangeRate').value = data.settings['سعر الصرف الحالي'] || 1;
    if (document.getElementById('ad1Text')) document.getElementById('ad1Text').value = data.settings['نص الإعلان 1'] || '';
    if (document.getElementById('ad1Url')) document.getElementById('ad1Url').value = data.settings['رابط الإعلان 1'] || '';
    if (document.getElementById('ad2Text')) document.getElementById('ad2Text').value = data.settings['نص الإعلان 2'] || '';
    if (document.getElementById('ad2Url')) document.getElementById('ad2Url').value = data.settings['رابط الإعلان 2'] || '';
    renderCategoriesDropdown();
    renderProductSelects();
    renderAccounting();
    renderOrders();
    renderProducts();
    renderRepairs();
  } catch (err) {
    console.error('Dashboard error:', err);
    showToast('الخطأ: ' + err.message);
  }
}

function renderProductSelects() {
  const posSel = document.getElementById('posVariantSelect');
  const purSel = document.getElementById('purVariantSelect');
  const rate = getRate();

  const options = adminState.variants.map(v => {
    const p = adminState.products.find(x => String(x['رقم المنتج']) === String(v['رقم المنتج']));
    const saleUSD = Number(v['سعر البيع (دولار)'] || 0);
    const saleSYP = Math.round(saleUSD * rate);
    const label = `${p ? p['اسم الموديل'] : v['رقم الخيار (Variant_ID)']} — متوفر: ${v['الكمية بالمخزون'] || 0} — البيع: ${saleSYP.toLocaleString('ar-SY')} ل.س (${saleUSD}$)`;
    return `<option value="${v['رقم الخيار (Variant_ID)']}" data-usd="${saleUSD}" data-syp="${saleSYP}" data-name="${p ? p['اسم الموديل'] : ''}">${label}</option>`;
  }).join('');

  if (posSel) {
    posSel.innerHTML = `<option value="CUSTOM" data-usd="0" data-syp="0" data-name="">➕ خدمة / منتج حر (غير مسجل بالمخزون)</option>` + options;
    onPosVariantChange();
  }
  if (purSel) purSel.innerHTML = options;
}

function onPosVariantChange() {
  const sel = document.getElementById('posVariantSelect');
  const opt = sel && sel.options[sel.selectedIndex];
  const isCustom = opt && opt.value === 'CUSTOM';
  const group = document.getElementById('posCustomNameGroup');
  if (group) group.classList.toggle('hidden', !isCustom);
  if (opt) document.getElementById('posPriceSYP').value = opt.dataset.syp || 0;
  updatePosPreview();
}

function updatePosPreview() {
  const rate = getRate();
  const syp = Number(document.getElementById('posPriceSYP')?.value) || 0;
  const qty = Number(document.getElementById('posQty')?.value) || 1;
  const unitUSD = syp / rate;
  const totalUSD = unitUSD * qty;
  const el = document.getElementById('posUsdPreview');
  if (el) el.textContent = `للقطعة: ${unitUSD.toFixed(2)}$ | الإجمالي: ${(syp * qty).toLocaleString('ar-SY')} ل.س (${totalUSD.toFixed(2)}$)`;
}

async function submitDirectSale() {
  const creds = getAdminCreds();
  const sel = document.getElementById('posVariantSelect');
  const opt = sel.options[sel.selectedIndex];
  if (!opt) { showToast('اختر منتجاً أو خدمة'); return; }

  const isCustom = opt.value === 'CUSTOM';
  const customName = (document.getElementById('posCustomName')?.value || '').trim();
  if (isCustom && !customName) { showToast('اكتب اسم الخدمة أو المنتج الحر'); return; }

  const qty = Number(document.getElementById('posQty').value) || 1;
  const priceSYP = Number(document.getElementById('posPriceSYP').value) || 0;
  const rate = getRate();
  const priceUSD = Number((priceSYP / rate).toFixed(4));

  const btn = document.getElementById('posSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'جاري التسجيل...';

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'createOrder',
        token: creds.token,
        source: 'المحل مباشر',
        deductStock: !isCustom,
        customerName: document.getElementById('posCustomerName').value.trim() || 'زبون مباشر',
        paymentMethod: document.getElementById('posPaymentMethod').value,
        shippingFee: 0,
        items: [{
          variantId: isCustom ? '' : opt.value,
          name: isCustom ? customName : opt.dataset.name,
          qty,
          salePriceUSD: priceUSD
        }]
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم تسجيل البيع (${data.orderId}) — ${(priceSYP * qty).toLocaleString('ar-SY')} ل.س`);
      document.getElementById('posQty').value = 1;
      document.getElementById('posCustomerName').value = '';
      if (document.getElementById('posCustomName')) document.getElementById('posCustomName').value = '';
      loadDashboardData();
    } else showToast(data.message || 'تعذر تسجيل البيع');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
  finally { btn.disabled = false; btn.textContent = 'تسجيل البيع وخصم من المخزون'; }
}

async function submitNewDebt() {
  const creds = getAdminCreds();
  const partyName = document.getElementById('debtParty').value.trim();
  const amountSYP = Number(document.getElementById('debtAmount').value) || 0;
  if (!partyName || amountSYP <= 0) { showToast('أدخل الاسم ومبلغ الفاتورة'); return; }
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'addDebtRecord',
        token: creds.token,
        type: document.getElementById('debtType').value,
        partyName,
        description: document.getElementById('debtDesc').value.trim(),
        amountSYP,
        paidSYP: Number(document.getElementById('debtPaid').value) || 0
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم تسجيل الدين (${data.id}) — المتبقي: ${data.remaining.toLocaleString('ar-SY')} ل.س`);
      document.getElementById('debtParty').value = '';
      document.getElementById('debtDesc').value = '';
      document.getElementById('debtAmount').value = 0;
      document.getElementById('debtPaid').value = 0;
      document.getElementById('debtCardBox').classList.add('hidden');
      loadDashboardData();
    } else showToast(data.message || 'تعذر الحفظ');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
}

async function submitStockPurchase() {
  const creds = getAdminCreds();
  const variantId = document.getElementById('purVariantSelect').value;
  const qty = Number(document.getElementById('purQty').value) || 0;
  const unitCostUSD = Number(document.getElementById('purUnitCostUSD').value) || 0;
  if (!variantId || qty <= 0) { showToast('اختر المنتج وأدخل كمية صحيحة'); return; }

  const btn = document.getElementById('purSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'جاري الحفظ...';
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'addStockPurchase',
        token: creds.token,
        variantId,
        qty,
        unitCostUSD,
        newSaleUSD: document.getElementById('purNewSaleUSD').value,
        supplier: document.getElementById('purSupplier').value.trim()
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تمت الإضافة! الكمية: ${data.totalQty} | متوسط التكلفة: ${data.weightedAvgCost}$`);
      document.getElementById('purQty').value = 1;
      document.getElementById('purUnitCostUSD').value = '';
      document.getElementById('purNewSaleUSD').value = '';
      document.getElementById('purchaseCardBox').classList.add('hidden');
      loadDashboardData();
    } else showToast(data.message || 'تعذر إضافة الدفعة');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
  finally { btn.disabled = false; btn.textContent = 'إضافة الدفعة وتحديث متوسط التكلفة'; }
}

// ================= المحاسبة =================
function inDateRange(val, fromStr, toStr) {
  if (!fromStr && !toStr) return true;
  if (!val) return false;
  const d = new Date(val);
  if (isNaN(d)) return false;
  const iso = d.toISOString().slice(0, 10);
  if (fromStr && iso < fromStr) return false;
  if (toStr && iso > toStr) return false;
  return true;
}

function setTodayFilter() {
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById('accFromDate').value = today;
  document.getElementById('accToDate').value = today;
  renderAccounting();
}

function clearDateFilter() {
  document.getElementById('accFromDate').value = '';
  document.getElementById('accToDate').value = '';
  renderAccounting();
}

function renderAccounting() {
  const rate = getRate();
  const fromStr = document.getElementById('accFromDate').value;
  const toStr = document.getElementById('accToDate').value;
  const orders = adminState.orders.filter(o => inDateRange(o['التاريخ والوقت'], fromStr, toStr) && o['حالة الطلب'] !== 'مرفوض - ملغي');
  const orderIds = new Set(orders.map(o => String(o['رقم الفاتورة / الطلب'])));
  const items = adminState.orderItems.filter(i => orderIds.has(String(i['رقم الفاتورة / الطلب'])));
  const repairs = adminState.repairs.filter(r => inDateRange(r['تاريخ التسليم'] || r['تاريخ الاستلام'], fromStr, toStr));
  const expenses = adminState.expenses.filter(e => inDateRange(e['التاريخ'], fromStr, toStr));

  const totalSalesSYP = orders.reduce((s, o) => s + (Number(o['المبلغ الإجمالي (ليرة سورية)'] || o['المبلغ الإجمالي']) || 0), 0);
  const totalSalesUSD = orders.reduce((s, o) => s + (Number(o['المبلغ الإجمالي (دولار)']) || ((Number(o['المبلغ الإجمالي (ليرة سورية)'] || 0)) / (Number(o['سعر الصرف وقت البيع']) || rate))), 0);

  const totalProfitSYP = items.reduce((s, i) => s + (Number(i['الربح الصافي للسطر (ليرة سورية)']) || 0), 0);
  const totalProfitUSD = items.reduce((s, i) => {
    const r = Number(i['سعر الصرف وقت البيع']) || rate;
    return s + ((Number(i['الربح الصافي للسطر (ليرة سورية)']) || 0) / r);
  }, 0);

  const totalRepairSYP = repairs.reduce((s, r) => s + (Number(r['السعر النهائي (ليرة سورية)']) || 0), 0);
  const totalRepairProfitSYP = repairs.reduce((s, r) => s + (Number(r['صافي الربح (ليرة سورية)']) || Number(r['السعر النهائي (ليرة سورية)']) || 0), 0);
  const totalExpensesSYP = expenses.reduce((s, e) => s + (Number(e['المبلغ']) || 0), 0);

  const capitalUSD = adminState.variants.reduce((s, v) => s + ((Number(v['سعر التكلفة (دولار)']) || 0) * (Number(v['الكمية بالمخزون']) || 0)), 0);
  const capitalSYP = Math.round(capitalUSD * rate);

  let debtsOnUs = 0, debtsForUs = 0;
  adminState.debts.forEach(d => {
    const rem = Number(d['المتبقي']) || 0;
    if (String(d['النوع (لنا عند زبون / علينا لمورد)']).includes('علينا')) debtsOnUs += rem;
    else debtsForUs += rem;
  });

  document.getElementById('kpiSales').innerHTML = `${Math.round(totalSalesSYP).toLocaleString('ar-SY')} ل.س<br><small style="color:var(--text-muted);">${totalSalesUSD.toFixed(2)} $</small>`;
  document.getElementById('kpiSalesProfit').innerHTML = `${Math.round(totalProfitSYP).toLocaleString('ar-SY')} ل.س<br><small style="color:var(--text-muted);">${totalProfitUSD.toFixed(2)} $</small>`;
  document.getElementById('kpiRepairRev').innerHTML = `${Math.round(totalRepairSYP).toLocaleString('ar-SY')} ل.س<br><small style="color:var(--success);">صافي الربح: ${Math.round(totalRepairProfitSYP).toLocaleString('ar-SY')} ل.س</small>`;
  document.getElementById('kpiCapital').innerHTML = `${capitalSYP.toLocaleString('ar-SY')} ل.س<br><small style="color:var(--text-muted);">${capitalUSD.toFixed(2)} $</small>`;
  document.getElementById('kpiExpenses').textContent = Math.round(totalExpensesSYP).toLocaleString('ar-SY');
  document.getElementById('kpiDebts').textContent = `علينا: ${debtsOnUs.toLocaleString('ar-SY')} | لنا: ${debtsForUs.toLocaleString('ar-SY')}`;

  document.getElementById('accOrdersBody').innerHTML = orders.length
    ? orders.slice().reverse().map(o => {
        const oid = String(o['رقم الفاتورة / الطلب']);
        const oRate = Number(o['سعر الصرف وقت البيع']) || rate;
        const oTotalSYP = Number(o['المبلغ الإجمالي (ليرة سورية)'] || o['المبلغ الإجمالي'] || 0);
        const oTotalUSD = Number(o['المبلغ الإجمالي (دولار)']) || (oTotalSYP / oRate);

        const oItems = adminState.orderItems.filter(i => String(i['رقم الفاتورة / الطلب']) === oid);
        const itemsText = oItems.length
          ? oItems.map(i => `${i['اسم المنتج'] || i['رقم الخيار (Variant_ID)']} (×${i['الكمية'] || 1})`).join('، ')
          : '—';
        const oProfitSYP = oItems.reduce((s, i) => s + (Number(i['الربح الصافي للسطر (ليرة سورية)']) || 0), 0);
        const oProfitUSD = oProfitSYP / oRate;

        return `
          <tr>
            <td><strong>${oid}</strong></td>
            <td>${o['التاريخ والوقت'] ? String(o['التاريخ والوقت']).slice(0, 10) : ''}</td>
            <td style="font-size:0.8rem; max-width:200px;">${itemsText}</td>
            <td>${o['اسم الزبون'] || ''}<br><small style="color:var(--text-muted);">${o['مصدر البيع'] || ''}</small></td>
            <td><strong>${oTotalSYP.toLocaleString('ar-SY')}</strong></td>
            <td>${oTotalUSD.toFixed(2)}$</td>
            <td style="color:var(--success); font-weight:700;">${Math.round(oProfitSYP).toLocaleString('ar-SY')} ل.س<br><small>(${oProfitUSD.toFixed(2)}$)</small></td>
            <td>${oRate}</td>
            <td>${o['حالة الطلب'] || ''}</td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="9" style="text-align:center; color:var(--text-muted);">لا توجد فواتير ضمن هذه الفترة.</td></tr>`;
}

function exportAccountingCSV() {
  const rate = getRate();
  const fromStr = document.getElementById('accFromDate').value;
  const toStr = document.getElementById('accToDate').value;
  const orders = adminState.orders.filter(o => inDateRange(o['التاريخ والوقت'], fromStr, toStr) && o['حالة الطلب'] !== 'مرفوض - ملغي');
  if (!orders.length) { showToast('لا توجد بيانات ضمن هذا الفلتر للتصدير'); return; }

  const headers = ['رقم الطلب', 'التاريخ', 'نوع القطعة / الأصناف', 'الزبون', 'المصدر', 'طريقة الدفع', 'الإجمالي (ل.س)', 'الإجمالي ($)', 'الربح (ل.س)', 'الربح ($)', 'سعر الصرف', 'الحالة'];
  const rows = orders.map(o => {
    const oid = String(o['رقم الفاتورة / الطلب']);
    const oRate = Number(o['سعر الصرف وقت البيع']) || rate;
    const oTotalSYP = Number(o['المبلغ الإجمالي (ليرة سورية)'] || o['المبلغ الإجمالي'] || 0);
    const oTotalUSD = Number(o['المبلغ الإجمالي (دولار)']) || (oTotalSYP / oRate);
    const oItems = adminState.orderItems.filter(i => String(i['رقم الفاتورة / الطلب']) === oid);
    const itemsText = oItems.map(i => `${i['اسم المنتج'] || ''} x${i['الكمية'] || 1}`).join(' | ');
    const oProfitSYP = oItems.reduce((s, i) => s + (Number(i['الربح الصافي للسطر (ليرة سورية)']) || 0), 0);

    return [
      oid,
      o['التاريخ والوقت'] ? String(o['التاريخ والوقت']).slice(0, 10) : '',
      itemsText,
      o['اسم الزبون'] || '',
      o['مصدر البيع'] || '',
      o['طريقة الدفع'] || '',
      oTotalSYP,
      oTotalUSD.toFixed(2),
      Math.round(oProfitSYP),
      (oProfitSYP / oRate).toFixed(2),
      oRate,
      o['حالة الطلب'] || ''
    ].map(val => `"${String(val).replace(/"/g, '""')}"`).join(',');
  });

  const csvContent = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `تقرير_محاسبة_شببلك_${fromStr || 'الكل'}_${toStr || 'اليوم'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('تم تصدير ملف الإكسل بنجاح');
}

// ================= الطلبات والتوصيل والحذف =================
function renderOrders() {
  const isManager = (getAdminCreds()?.role || '') === 'مدير';
  const statuses = ['بانتظار التأكيد', 'مؤكد - قيد التجهيز', 'تم التسليم', 'مرفوض - ملغي'];
  const body = document.getElementById('adminOrdersBody');
  body.innerHTML = adminState.orders.length
    ? adminState.orders.slice().reverse().map(o => {
        const orderId = o['رقم الفاتورة / الطلب'];
        const phone = String(o['رقم الواتساب'] || '').replace(/\D/g, '');
        const ship = Number(o['تكلفة التوصيل'] || 0);
        const total = Number(o['المبلغ الإجمالي (ليرة سورية)'] || o['المبلغ الإجمالي'] || 0);
        const waMsg = encodeURIComponent(
          `مرحباً ${o['اسم الزبون'] || ''}، بخصوص طلبك رقم ${orderId} من متجر شببلك:\n` +
          `• أجور التوصيل: ${ship.toLocaleString('ar-SY')} ل.س\n` +
          `• الإجمالي النهائي مع التوصيل: ${total.toLocaleString('ar-SY')} ل.س\n` +
          `يرجى التأكيد للبدء بالتجهيز.`
        );
        const waLink = phone ? `https://wa.me/${phone}?text=${waMsg}` : '#';
        const receiptCell = o['رابط صورة الإيصال']
          ? `<a href="${o['رابط صورة الإيصال']}" target="_blank" rel="noopener" style="color:var(--blue); font-weight:700;">عرض</a>`
          : '—';
        return `
          <tr>
            <td><strong>${orderId}</strong></td>
            <td>${o['اسم الزبون'] || ''}<br><small>${o['رقم الواتساب'] || ''}</small></td>
            <td>${o['طريقة الدفع'] || ''}</td>
            <td>${o['رقم عملية شام كاش'] || '—'}</td>
            <td>${receiptCell}</td>
            <td style="min-width:130px;">
              ${isManager
                ? `<div style="display:flex; gap:4px; align-items:center;">
                     <input type="number" id="ship-${orderId}" class="form-control" style="padding:4px 6px; font-size:0.78rem; width:80px;" value="${ship}" />
                     <button class="btn btn-blue" style="padding:4px 6px; font-size:0.72rem;" onclick="saveOrderShipping('${orderId}')">حفظ</button>
                   </div>`
                : `${ship.toLocaleString('ar-SY')}`
              }
            </td>
            <td><strong>${total.toLocaleString('ar-SY')}</strong></td>
            <td>
              ${isManager
                ? `<select class="form-control" style="padding:4px 8px; font-size:0.78rem;" onchange="changeOrderStatus('${orderId}', this.value)">
                     ${statuses.map(s => `<option value="${s}" ${o['حالة الطلب'] === s ? 'selected' : ''}>${s}</option>`).join('')}
                   </select>`
                : `${o['حالة الطلب'] || ''}`
              }
            </td>
            <td style="display:flex; gap:4px;">
              ${phone ? `<a class="btn btn-gold" style="padding:4px 8px; font-size:0.72rem;" href="${waLink}" target="_blank" rel="noopener">واتساب</a>` : ''}
              ${isManager ? `<button class="btn btn-outline" style="padding:4px 8px; font-size:0.72rem; color:var(--danger); border-color:var(--danger);" onclick="deleteOrder('${orderId}')">حذف</button>` : ''}
            </td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="9" style="text-align:center; color:var(--text-muted);">لا توجد طلبات حالياً.</td></tr>`;
}

async function saveOrderShipping(orderId) {
  const creds = getAdminCreds();
  const val = Number(document.getElementById(`ship-${orderId}`).value) || 0;
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'updateOrderShipping', orderId, shippingFee: val, token: creds.token })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم تحديث التوصيل للطلب ${orderId} والإجمالي: ${data.newTotal.toLocaleString('ar-SY')} ل.س`);
      loadDashboardData();
    } else showToast(data.message || 'تعذر التحديث');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
}

async function changeOrderStatus(orderId, status) {
  const creds = getAdminCreds();
  if (status === 'مرفوض - ملغي' && !confirm('سيتم رفض الطلب وإرجاع الكميات للمخزون تلقائياً. متابعة؟')) {
    renderOrders();
    return;
  }
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'updateOrderStatus', orderId, status, token: creds.token })
    });
    const data = await res.json();
    if (data.success) { showToast(`تم تحديث حالة الطلب ${orderId}`); loadDashboardData(); }
    else showToast(data.message || 'تعذر التحديث');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
}

async function deleteOrder(orderId) {
  if (!confirm(`هل أنت متأكد من حذف الطلب/الفاتورة ${orderId} وإرجاع الكميات للمخزون؟`)) return;
  const creds = getAdminCreds();
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'deleteOrder', orderId, token: creds.token })
    });
    const data = await res.json();
    if (data.success) { showToast(`تم حذف ${orderId} بنجاح`); loadDashboardData(); }
    else showToast(data.message || 'تعذر الحذف');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
}

// ================= المنتجات والتصنيفات =================
function renderCategoriesDropdown() {
  const sel = document.getElementById('pCategory');
  sel.innerHTML = adminState.categories.length
    ? adminState.categories.map(c => `<option value="${c['رقم التصنيف']}">${c['اسم التصنيف']}</option>`).join('')
    : `<option value="CAT-1">موبايلات جديدة</option>`;
}

async function promptAddCategory() {
  const name = prompt('اكتب اسم التصنيف الجديد (مثلاً: ساعات ذكية):');
  if (!name || !name.trim()) return;
  const creds = getAdminCreds();
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'addCategory', name: name.trim(), token: creds.token })
    });
    const data = await res.json();
    if (data.success) { showToast('تمت إضافة التصنيف بنجاح'); loadDashboardData(); }
  } catch (e) { showToast('تعذر إضافة التصنيف'); }
}

function renderProducts() {
  const isManager = (getAdminCreds()?.role || '') === 'مدير';
  document.getElementById('adminProductsBody').innerHTML = adminState.products.map(p => {
    const id = p['رقم المنتج'];
    const v = adminState.variants.find(x => String(x['رقم المنتج']) === String(id));
    return `
      <tr>
        <td><strong>${p['اسم الموديل'] || ''}</strong></td>
        <td>${p['الماركة'] || ''}</td>
        <td>${p['الحالة'] || ''}</td>
        <td>${v ? v['سعر البيع (دولار)'] : 0}$</td>
        <td>${v ? v['الكمية بالمخزون'] : 0}</td>
        <td>${p['قسم العرض / ضمن العروض؟'] || 'لا'}</td>
        <td style="display:flex; gap:6px;">
          ${isManager ? `<button class="btn btn-blue" style="padding:4px 8px; font-size:0.75rem;" onclick="startEditProduct('${id}')">تعديل</button>` : '—'}
          ${isManager ? `<button class="btn btn-outline" style="padding:4px 8px; font-size:0.75rem; color:var(--danger); border-color:var(--danger);" onclick="confirmDeleteProduct('${id}', '${(p['اسم الموديل'] || '').replace(/'/g, '')}')">حذف</button>` : ''}
        </td>
      </tr>`;
  }).join('');
}

function startEditProduct(productId) {
  const p = adminState.products.find(x => String(x['رقم المنتج']) === String(productId));
  if (!p) return;
  const v = adminState.variants.find(x => String(x['رقم المنتج']) === String(productId));
  adminState.editingProductId = productId;

  document.getElementById('pName').value = p['اسم الموديل'] || '';
  document.getElementById('pBrand').value = p['الماركة'] || '';
  document.getElementById('pCategory').value = p['رقم التصنيف'] || '';
  document.getElementById('pCondition').value = p['الحالة'] || 'جديد';
  document.getElementById('pCostUSD').value = v ? (v['سعر التكلفة (دولار)'] || 0) : 0;
  document.getElementById('pSaleUSD').value = v ? (v['سعر البيع (دولار)'] || 0) : 0;
  document.getElementById('pQty').value = v ? (v['الكمية بالمخزون'] || 1) : 1;
  document.getElementById('pOfferUSD').value = p['سعر العرض (دولار)'] || '';
  document.getElementById('pBattery').value = p['نسبة البطارية / ملاحظات شكلية'] || '';
  document.getElementById('pIsOffer').checked = String(p['قسم العرض / ضمن العروض؟']).trim() === 'نعم';

  document.getElementById('productFormTitle').textContent = `تعديل المنتج: ${p['اسم الموديل']}`;
  document.getElementById('addProductBtn').textContent = 'حفظ التعديلات';
  document.getElementById('cancelEditBtn').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cancelEditProduct() {
  adminState.editingProductId = null;
  document.getElementById('pName').value = '';
  document.getElementById('pBrand').value = '';
  document.getElementById('pImageFile').value = '';
  document.getElementById('productFormTitle').textContent = 'إضافة منتج جديد (مع ضغط تلقائي للصورة WebP)';
  document.getElementById('addProductBtn').textContent = 'حفظ المنتج ورفع الصورة';
  document.getElementById('cancelEditBtn').classList.add('hidden');
}

async function compressImageToWebP(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > IMAGE_COMPRESS.maxWidth || height > IMAGE_COMPRESS.maxHeight) {
          const ratio = Math.min(IMAGE_COMPRESS.maxWidth / width, IMAGE_COMPRESS.maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL(IMAGE_COMPRESS.format, IMAGE_COMPRESS.quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function submitProductForm() {
  const creds = getAdminCreds();
  const btn = document.getElementById('addProductBtn');
  const name = document.getElementById('pName').value.trim();
  if (!name) { showToast('أدخل اسم المنتج'); return; }

  let imageBase64 = '';
  const fileInput = document.getElementById('pImageFile');
  if (fileInput.files && fileInput.files[0]) imageBase64 = await compressImageToWebP(fileInput.files[0]);

  btn.disabled = true;
  btn.textContent = 'جاري الحفظ...';
  const isEdit = !!adminState.editingProductId;

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: isEdit ? 'updateProduct' : 'addProduct',
        productId: adminState.editingProductId,
        token: creds.token,
        name,
        brand: document.getElementById('pBrand').value.trim(),
        categoryId: document.getElementById('pCategory').value,
        condition: document.getElementById('pCondition').value,
        costUSD: document.getElementById('pCostUSD').value,
        saleUSD: document.getElementById('pSaleUSD').value,
        qty: document.getElementById('pQty').value,
        offerPriceUSD: document.getElementById('pOfferUSD').value,
        batteryOrNotes: document.getElementById('pBattery').value.trim(),
        isOffer: document.getElementById('pIsOffer').checked,
        imageBase64
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast(isEdit ? 'تم حفظ التعديلات بنجاح' : 'تم إضافة المنتج وضغط الصورة بنجاح');
      cancelEditProduct();
      loadDashboardData();
    } else showToast(data.message || 'حدث خطأ');
  } catch (err) { showToast('تعذر الاتصال بالخادم'); }
  finally { btn.disabled = false; if (!adminState.editingProductId) btn.textContent = 'حفظ المنتج ورفع الصورة'; }
}

async function confirmDeleteProduct(productId, name) {
  if (!confirm(`هل أنت متأكد من حذف المنتج "${name}"؟ لن يؤثر ذلك على الفواتير والقيود السابقة.`)) return;
  const creds = getAdminCreds();
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'deleteProduct', productId, token: creds.token })
    });
    const data = await res.json();
    if (data.success) { showToast('تم حذف المنتج بنجاح'); loadDashboardData(); }
    else showToast(data.message || 'تعذر الحذف');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
}

// ================= الصيانة (السوري + مربع الحوار المحاسبي عند التسليم) =================
async function lookupCustomerForRepair() {
  const creds = getAdminCreds();
  const phone = document.getElementById('rPhone').value.trim();
  const note = document.getElementById('rCustomerMatch');
  if (!phone) return;
  try {
    const res = await fetch(`${API_URL}?action=findCustomerByPhone&phone=${encodeURIComponent(phone)}&token=${encodeURIComponent(creds.token)}`);
    const data = await res.json();
    if (data.success && data.customer) {
      adminState.linkedCustomerId = data.customer['معرف الزبون (Customer_ID)'];
      document.getElementById('rCustomerName').value = data.customer['الاسم الكامل'] || '';
      note.textContent = `تم الربط بحساب الزبون: ${adminState.linkedCustomerId}`;
    } else {
      adminState.linkedCustomerId = '';
      note.textContent = 'لم يُعثر على حساب مسجل بهذا الرقم';
    }
  } catch (e) {}
}

async function submitNewRepair() {
  const creds = getAdminCreds();
  const model = document.getElementById('rModel').value.trim();
  if (!model) { showToast('أدخل موديل الجهاز'); return; }
  const rate = getRate();
  const priceSYP = Number(document.getElementById('rPriceSYP')?.value) || 0;
  const priceUSD = Number((priceSYP / rate).toFixed(4));
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'addRepairTicket',
        token: creds.token,
        customerId: adminState.linkedCustomerId,
        customerName: document.getElementById('rCustomerName').value.trim(),
        whatsapp: document.getElementById('rPhone').value.trim(),
        deviceType: document.getElementById('rDeviceType').value,
        model,
        issue: document.getElementById('rIssue').value.trim(),
        conditionOnReceive: document.getElementById('rCondition').value.trim(),
        finalPriceUSD: priceUSD
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم تسجيل الجهاز بكود: ${data.code}`);
      adminState.linkedCustomerId = '';
      document.getElementById('rModel').value = '';
      document.getElementById('rIssue').value = '';
      document.getElementById('rCondition').value = '';
      if (document.getElementById('rPriceSYP')) document.getElementById('rPriceSYP').value = '';
      loadDashboardData();
    } else showToast(data.message || 'تعذر تسجيل الصيانة');
  } catch (e) { showToast('تعذر تسجيل الصيانة'); }
}

function renderRepairs() {
  const rate = getRate();
  const isManager = (getAdminCreds()?.role || '') === 'مدير';
  const statuses = [
    'تم الاستلام - قيد الفحص',
    'بانتظار موافقة الزبون على الكلفة',
    'قيد الصيانة',
    'جاهز للاستلام',
    'تم التسليم',
    'مرفوض من الزبون - بانتظار الاستلام',
    'مرفوض من المحل - تعذر الإصلاح'
  ];
  document.getElementById('adminRepairsBody').innerHTML = adminState.repairs.slice().reverse().map(r => {
    const code = r['كود المتابعة'];
    const priceUSD = Number(r['السعر النهائي للزبون'] || 0);
    const priceSYP = Number(r['السعر النهائي (ليرة سورية)']) || Math.round(priceUSD * rate);
    const phone = String(r['رقم الواتساب'] || '').replace(/\D/g, '');
    const msg = encodeURIComponent(`مرحباً ${r['اسم الزبون'] || ''}، حالة جهازك (${r['الموديل']}) كود ${code}: ${r['حالة الصيانة الحالية']} - الكلفة: ${priceSYP.toLocaleString('ar-SY')} ل.س.`);
    const waLink = phone ? `https://wa.me/${phone}?text=${msg}` : '#';
    return `
      <tr>
        <td><strong>${code}</strong></td>
        <td>${r['اسم الزبون'] || ''}</td>
        <td>${r['نوع الجهاز'] || ''} - ${r['الموديل'] || ''}</td>
        <td>${r['العطل المبلغ عنه'] || ''}</td>
        <td style="min-width:140px;">
          <div style="display:flex; gap:4px; align-items:center;">
            <input type="number" id="rprice-${code}" class="form-control" style="padding:4px 6px; font-size:0.78rem; width:85px;" value="${priceSYP}" />
            <button class="btn btn-blue" style="padding:4px 6px; font-size:0.72rem;" onclick="saveRepairPrice('${code}', '${r['حالة الصيانة الحالية']}')">حفظ</button>
          </div>
          <small style="color:var(--text-muted);">≈ ${priceUSD.toFixed(2)} $</small>
        </td>
        <td>
          <select class="form-control" style="padding:4px 8px; font-size:0.78rem;" onchange="changeRepairStatus('${code}', this.value, ${priceSYP})">
            ${statuses.map(s => `<option value="${s}" ${r['حالة الصيانة الحالية'] === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
        <td style="display:flex; gap:4px;">
          ${phone ? `<a class="btn btn-gold" style="padding:4px 8px; font-size:0.72rem;" href="${waLink}" target="_blank" rel="noopener">واتساب</a>` : ''}
          ${isManager ? `<button class="btn btn-outline" style="padding:4px 8px; font-size:0.72rem; color:var(--danger); border-color:var(--danger);" onclick="deleteRepair('${code}')">حذف</button>` : ''}
        </td>
      </tr>`;
  }).join('');
}

async function saveRepairPrice(code, currentStatus) {
  const creds = getAdminCreds();
  const rate = getRate();
  const priceSYP = Number(document.getElementById(`rprice-${code}`).value) || 0;
  const priceUSD = Number((priceSYP / rate).toFixed(4));
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'updateRepairStatus', code, status: currentStatus, finalPriceUSD: priceUSD, token: creds.token })
    });
    const data = await res.json();
    if (data.success) { showToast(`تم حفظ السعر: ${priceSYP.toLocaleString('ar-SY')} ل.س (${priceUSD.toFixed(2)}$)`); loadDashboardData(); }
    else showToast(data.message || 'تعذر الحفظ');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
}

async function changeRepairStatus(code, status, currentPriceSYP = 0) {
  const creds = getAdminCreds();
  const rate = getRate();
  const payload = { action: 'updateRepairStatus', code, status, token: creds.token };

  if (status === 'تم التسليم') {
    const costInput = prompt('كم كلّفتك قطع الغيار (بالليرة السورية)؟\n(اكتب 0 إذا لم تستخدم قطع غيار):', '0');
    if (costInput === null) { renderRepairs(); return; }
    const priceInput = prompt('كم المبلغ النهائي الذي أخدته من الزبون (بالليرة السورية)؟', String(currentPriceSYP || 0));
    if (priceInput === null) { renderRepairs(); return; }

    const partsSYP = Number(costInput) || 0;
    const finalSYP = Number(priceInput) || 0;
    payload.partsCost = Number((partsSYP / rate).toFixed(4));
    payload.finalPriceUSD = Number((finalSYP / rate).toFixed(4));
    payload.laborCost = Math.max(0, Number((payload.finalPriceUSD - payload.partsCost).toFixed(4)));
    payload.paymentStatus = 'مدفوع';
  }

  try {
    const res = await fetch(API_URL, { method: 'POST', body: JSON.stringify(payload) });
    const data = await res.json();
    if (data.success) {
      if (status === 'تم التسليم') {
        showToast(`تم التسليم والترحيل للمحاسبة! صافي ربح الصيانة: ${Number(data.profitSYP || 0).toLocaleString('ar-SY')} ل.س`);
      } else {
        showToast(status === 'جاهز للاستلام' ? 'تم التحديث وإرسال إشعار للزبون' : 'تم تحديث الحالة');
      }
      loadDashboardData();
    }
  } catch (e) { showToast('فشل تحديث الحالة'); }
}

async function deleteRepair(code) {
  if (!confirm(`هل أنت متأكد من حذف تذكرة الصيانة رقم ${code} نهائياً؟`)) return;
  const creds = getAdminCreds();
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'deleteRepairTicket', code, token: creds.token })
    });
    const data = await res.json();
    if (data.success) { showToast(`تم حذف تذكرة الصيانة ${code}`); loadDashboardData(); }
    else showToast(data.message || 'تعذر الحذف');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
}

// ================= الإعدادات وسعر الصرف والإعلانات =================
async function saveExchangeRate() {
  const creds = getAdminCreds();
  const rate = Number(document.getElementById('sExchangeRate').value);
  if (!rate || rate <= 0) { showToast('أدخل سعر صرف صحيح'); return; }
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'updateExchangeRate', rate, token: creds.token })
    });
    const data = await res.json();
    if (data.success) {
      adminState.settings['سعر الصرف الحالي'] = rate;
      showToast(`تم تحديث سعر الصرف إلى ${rate}`);
      renderProductSelects();
      renderAccounting();
      renderRepairs();
    } else showToast(data.message || 'غير مصرح لك');
  } catch (e) { showToast('تعذر تحديث سعر الصرف'); }
}

async function saveAdsSettings() {
  const creds = getAdminCreds();
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'updateAds',
        token: creds.token,
        ad1Text: document.getElementById('ad1Text').value.trim(),
        ad1Url: document.getElementById('ad1Url').value.trim(),
        ad2Text: document.getElementById('ad2Text').value.trim(),
        ad2Url: document.getElementById('ad2Url').value.trim()
      })
    });
    const data = await res.json();
    if (data.success) showToast('تم حفظ الإعلانات بنجاح');
    else showToast(data.message || 'غير مصرح لك');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2800);
}
