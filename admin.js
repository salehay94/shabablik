/**
 * منطق لوحة التحكم والمحاسبة - محل شببلك | SHABABLIK
 */

const { API_URL, STORAGE_KEYS, IMAGE_COMPRESS } = window.STORE_CONFIG;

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
  linkedCustomerId: ''
};

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  document.getElementById('themeToggleBtn').addEventListener('click', toggleTheme);
  loadDashboardData();
});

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

function switchAdminTab(tab) {
  document.querySelectorAll('.admin-section').forEach(s => s.classList.add('hidden'));
  document.getElementById(`atab-${tab}`).classList.remove('hidden');
  document.querySelectorAll('[data-atab]').forEach(b => {
    const active = b.dataset.atab === tab;
    b.className = `btn ${active ? 'btn-blue' : 'btn-outline'}`;
  });
}

async function loadDashboardData() {
  try {
    const res = await fetch(`${API_URL}?action=getAdminDashboard`);
    const data = await res.json();
    if (!data.success) {
      showToast('تعذر تحميل بيانات لوحة التحكم');
      return;
    }
    Object.assign(adminState, data);
    document.getElementById('sExchangeRate').value = data.settings['سعر الصرف الحالي'] || 1;

    renderCategoriesDropdown();
    renderAccounting();
    renderOrders();
    renderProducts();
    renderRepairs();
  } catch (err) {
    showToast('خطأ في الاتصال بالخادم');
  }
}

// ================= المحاسبة وفلتر التاريخ =================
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
  const fromStr = document.getElementById('accFromDate').value;
  const toStr = document.getElementById('accToDate').value;

  const orders = adminState.orders.filter(o => inDateRange(o['التاريخ والوقت'], fromStr, toStr));
  const orderIds = new Set(orders.map(o => String(o['رقم الفاتورة / الطلب'])));
  const items = adminState.orderItems.filter(i => orderIds.has(String(i['رقم الفاتورة / الطلب'])));
  const repairs = adminState.repairs.filter(r => inDateRange(r['تاريخ التسليم'] || r['تاريخ الاستلام'], fromStr, toStr));
  const expenses = adminState.expenses.filter(e => inDateRange(e['التاريخ'], fromStr, toStr));
  const purchases = adminState.purchases.filter(p => inDateRange(p['التاريخ'], fromStr, toStr));

  const totalSales = orders.reduce((s, o) => s + (Number(o['المبلغ الإجمالي (ليرة سورية)'] || o['المبلغ الإجمالي']) || 0), 0);
  const totalSalesProfit = items.reduce((s, i) => s + (Number(i['الربح الصافي للسطر (ليرة سورية)']) || 0), 0);
  const totalRepairRev = repairs.reduce((s, r) => s + (Number(r['السعر النهائي (ليرة سورية)']) || 0), 0);
  const totalExpenses = expenses.reduce((s, e) => s + (Number(e['المبلغ']) || 0), 0);
  const totalPurchases = purchases.reduce((s, p) => s + (Number(p['إجمالي الفاتورة']) || 0), 0);

  let debtsOnUs = 0;
  let debtsForUs = 0;
  adminState.debts.forEach(d => {
    const rem = Number(d['المتبقي']) || 0;
    if (String(d['النوع (لنا عند زبون / علينا لمورد)']).includes('علينا')) debtsOnUs += rem;
    else debtsForUs += rem;
  });

  document.getElementById('kpiSales').textContent = Math.round(totalSales).toLocaleString('ar-SY');
  document.getElementById('kpiSalesProfit').textContent = Math.round(totalSalesProfit).toLocaleString('ar-SY');
  document.getElementById('kpiRepairRev').textContent = Math.round(totalRepairRev).toLocaleString('ar-SY');
  document.getElementById('kpiExpenses').textContent = Math.round(totalExpenses).toLocaleString('ar-SY');
  document.getElementById('kpiPurchases').textContent = Math.round(totalPurchases).toLocaleString('ar-SY');
  document.getElementById('kpiDebts').textContent = `علينا: ${debtsOnUs.toLocaleString('ar-SY')} | لنا: ${debtsForUs.toLocaleString('ar-SY')}`;

  const body = document.getElementById('accOrdersBody');
  body.innerHTML = orders.length
    ? orders.map(o => `
        <tr>
          <td><strong>${o['رقم الفاتورة / الطلب']}</strong></td>
          <td>${o['التاريخ والوقت'] ? String(o['التاريخ والوقت']).slice(0, 10) : ''}</td>
          <td>${o['اسم الزبون'] || ''}</td>
          <td>${o['مصدر البيع'] || ''}</td>
          <td>${Number(o['المبلغ الإجمالي (ليرة سورية)'] || o['المبلغ الإجمالي'] || 0).toLocaleString('ar-SY')}</td>
          <td>${o['سعر الصرف وقت البيع'] || '-'}</td>
          <td>${o['حالة الطلب'] || ''}</td>
        </tr>
      `).join('')
    : `<tr><td colspan="7" style="text-align:center; color:var(--text-muted);">لا توجد فواتير ضمن هذه الفترة.</td></tr>`;
}

// ================= الطلبات وشام كاش =================
function renderOrders() {
  const body = document.getElementById('adminOrdersBody');
  body.innerHTML = adminState.orders.length
    ? adminState.orders.slice().reverse().map(o => {
        const phone = String(o['رقم الواتساب'] || '').replace(/\D/g, '');
        const waMsg = encodeURIComponent(`مرحباً ${o['اسم الزبون'] || ''}، بخصوص طلبك رقم ${o['رقم الفاتورة / الطلب']} من متجر شببلك.`);
        const waLink = phone ? `https://wa.me/${phone}?text=${waMsg}` : '#';
        const receiptCell = o['رابط صورة الإيصال']
          ? `<a href="${o['رابط صورة الإيصال']}" target="_blank" rel="noopener" style="color:var(--blue); font-weight:700;">عرض</a>`
          : '—';
        return `
          <tr>
            <td><strong>${o['رقم الفاتورة / الطلب']}</strong></td>
            <td>${o['اسم الزبون'] || ''}<br><small>${o['رقم الواتساب'] || ''}</small></td>
            <td>${o['طريقة الدفع'] || ''}</td>
            <td>${o['رقم عملية شام كاش'] || '—'}</td>
            <td>${receiptCell}</td>
            <td>${Number(o['المبلغ الإجمالي'] || 0).toLocaleString('ar-SY')}</td>
            <td>${o['حالة الطلب'] || ''}</td>
            <td>${phone ? `<a class="btn btn-gold" style="padding:4px 8px; font-size:0.75rem;" href="${waLink}" target="_blank" rel="noopener">واتساب</a>` : '—'}</td>
          </tr>
        `;
      }).join('')
    : `<tr><td colspan="8" style="text-align:center; color:var(--text-muted);">لا توجد طلبات حالياً.</td></tr>`;
}

// ================= المنتجات وضغط الصور WebP =================
function renderCategoriesDropdown() {
  const sel = document.getElementById('pCategory');
  sel.innerHTML = adminState.categories.length
    ? adminState.categories.map(c => `<option value="${c['رقم التصنيف']}">${c['اسم التصنيف']}</option>`).join('')
    : `<option value="CAT-1">عام</option>`;
}

function renderProducts() {
  const body = document.getElementById('adminProductsBody');
  body.innerHTML = adminState.products.map(p => {
    const v = adminState.variants.find(x => String(x['رقم المنتج']) === String(p['رقم المنتج']));
    return `
      <tr>
        <td><strong>${p['اسم الموديل'] || ''}</strong></td>
        <td>${p['الماركة'] || ''}</td>
        <td>${p['الحالة'] || ''}</td>
        <td>${v ? v['سعر البيع (دولار)'] : 0}$</td>
        <td>${v ? v['الكمية بالمخزون'] : 0}</td>
        <td>${p['قسم العرض / ضمن العروض؟'] || 'لا'}</td>
      </tr>
    `;
  }).join('');
}

async function compressImageToWebP(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        const maxW = IMAGE_COMPRESS.maxWidth;
        const maxH = IMAGE_COMPRESS.maxHeight;
        if (width > maxW || height > maxH) {
          const ratio = Math.min(maxW / width, maxH / height);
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

async function submitNewProduct() {
  const btn = document.getElementById('addProductBtn');
  const name = document.getElementById('pName').value.trim();
  if (!name) { showToast('أدخل اسم المنتج'); return; }

  let imageBase64 = '';
  const fileInput = document.getElementById('pImageFile');
  if (fileInput.files && fileInput.files[0]) {
    imageBase64 = await compressImageToWebP(fileInput.files[0]);
  }

  btn.disabled = true;
  btn.textContent = 'جاري الرفع والحفظ...';
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'addProduct',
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
      showToast('تم إضافة المنتج وضغط الصورة بنجاح');
      document.getElementById('pName').value = '';
      document.getElementById('pImageFile').value = '';
      loadDashboardData();
    } else {
      showToast('حدث خطأ أثناء الإضافة');
    }
  } catch (err) {
    showToast('تعذر الاتصال بالخادم');
  } finally {
    btn.disabled = false;
    btn.textContent = 'حفظ المنتج ورفع الصورة';
  }
}

// ================= الصيانة والإشعارات =================
async function lookupCustomerForRepair() {
  const phone = document.getElementById('rPhone').value.trim();
  const note = document.getElementById('rCustomerMatch');
  if (!phone) return;
  try {
    const res = await fetch(`${API_URL}?action=findCustomerByPhone&phone=${encodeURIComponent(phone)}`);
    const data = await res.json();
    if (data.success && data.customer) {
      adminState.linkedCustomerId = data.customer['معرف الزبون (Customer_ID)'];
      document.getElementById('rCustomerName').value = data.customer['الاسم الكامل'] || '';
      note.textContent = `تم الربط بحساب الزبون: ${adminState.linkedCustomerId}`;
    } else {
      adminState.linkedCustomerId = '';
      note.textContent = 'لم يُعثر على حساب مسجل بهذا الرقم (سيُسجل كزبون جديد)';
    }
  } catch (e) {}
}

async function submitNewRepair() {
  const model = document.getElementById('rModel').value.trim();
  if (!model) { showToast('أدخل موديل الجهاز'); return; }
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'addRepairTicket',
        customerId: adminState.linkedCustomerId,
        customerName: document.getElementById('rCustomerName').value.trim(),
        whatsapp: document.getElementById('rPhone').value.trim(),
        deviceType: document.getElementById('rDeviceType').value,
        model,
        issue: document.getElementById('rIssue').value.trim(),
        conditionOnReceive: document.getElementById('rCondition').value.trim()
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم تسجيل الجهاز بكود: ${data.code}`);
      adminState.linkedCustomerId = '';
      loadDashboardData();
    }
  } catch (e) {
    showToast('تعذر تسجيل الصيانة');
  }
}

function renderRepairs() {
  const body = document.getElementById('adminRepairsBody');
  const statuses = ['تم الاستلام - قيد الفحص', 'بانتظار موافقة الزبون على الكلفة', 'قيد الصيانة', 'جاهز للاستلام', 'تم التسليم'];
  body.innerHTML = adminState.repairs.slice().reverse().map(r => {
    const code = r['كود المتابعة'];
    const phone = String(r['رقم الواتساب'] || '').replace(/\D/g, '');
    const msg = encodeURIComponent(`مرحباً ${r['اسم الزبون'] || ''}، حالة جهازك (${r['الموديل']}) كود ${code}: ${r['حالة الصيانة الحالية']}.`);
    const waLink = phone ? `https://wa.me/${phone}?text=${msg}` : '#';
    return `
      <tr>
        <td><strong>${code}</strong></td>
        <td>${r['اسم الزبون'] || ''}</td>
        <td>${r['نوع الجهاز'] || ''} - ${r['الموديل'] || ''}</td>
        <td>${r['العطل المبلغ عنه'] || ''}</td>
        <td>${r['السعر النهائي للزبون'] || 0}$</td>
        <td>
          <select class="form-control" style="padding:4px 8px; font-size:0.78rem;" onchange="changeRepairStatus('${code}', this.value)">
            ${statuses.map(s => `<option value="${s}" ${r['حالة الصيانة الحالية'] === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
        <td>${phone ? `<a class="btn btn-gold" style="padding:4px 8px; font-size:0.75rem;" href="${waLink}" target="_blank" rel="noopener">واتساب</a>` : '—'}</td>
      </tr>
    `;
  }).join('');
}

async function changeRepairStatus(code, status) {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'updateRepairStatus', code, status })
    });
    const data = await res.json();
    if (data.success) {
      showToast(status === 'جاهز للاستلام' ? 'تم التحديث وإرسال إشعار للزبون' : 'تم تحديث الحالة');
      loadDashboardData();
    }
  } catch (e) {
    showToast('فشل تحديث الحالة');
  }
}

// ================= الإعدادات وسعر الصرف =================
async function saveExchangeRate() {
  const rate = Number(document.getElementById('sExchangeRate').value);
  if (!rate || rate <= 0) { showToast('أدخل سعر صرف صحيح'); return; }
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'updateExchangeRate', rate })
    });
    const data = await res.json();
    if (data.success) showToast(`تم تحديث سعر الصرف إلى ${rate}`);
  } catch (e) {
    showToast('تعذر تحديث سعر الصرف');
  }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2800);
}