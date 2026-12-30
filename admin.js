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
  if (saved && saved.email && saved.pass) {
    document.getElementById('adminLoginGate').classList.remove('open');
    applyRoleVisibility(saved.role || 'مدير');
    loadDashboardData();
  }
});

function getAdminCreds() {
  try { return JSON.parse(sessionStorage.getItem(ADMIN_SESSION_KEY)) || null; } catch (e) { return null; }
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

    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ email, pass, name: data.admin.name, role: data.admin.role }));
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

function doAdminLogout() {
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
  else if (!isManager) switchAdminTab('orders');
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
  if (!creds) return;
  try {
    const url = `${API_URL}?action=getAdminDashboard&adminEmail=${encodeURIComponent(creds.email)}&adminPass=${encodeURIComponent(creds.pass)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data.success) {
      if (data.unauthorized) doAdminLogout();
      else showToast(data.message || 'تعذر تحميل البيانات');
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
  const fromStr = document.getElementById('accFromDate').value;
  const toStr = document.getElementById('accToDate').value;
  const orders = adminState.orders.filter(o => inDateRange(o['التاريخ والوقت'], fromStr, toStr) && o['حالة الطلب'] !== 'مرفوض - ملغي');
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

  let debtsOnUs = 0, debtsForUs = 0;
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

  document.getElementById('accOrdersBody').innerHTML = orders.length
    ? orders.map(o => `<tr><td><strong>${o['رقم الفاتورة / الطلب']}</strong></td><td>${o['التاريخ والوقت'] ? String(o['التاريخ والوقت']).slice(0, 10) : ''}</td><td>${o['اسم الزبون'] || ''}</td><td>${o['مصدر البيع'] || ''}</td><td>${Number(o['المبلغ الإجمالي (ليرة سورية)'] || o['المبلغ الإجمالي'] || 0).toLocaleString('ar-SY')}</td><td>${o['سعر الصرف وقت البيع'] || '-'}</td><td>${o['حالة الطلب'] || ''}</td></tr>`).join('')
    : `<tr><td colspan="7" style="text-align:center; color:var(--text-muted);">لا توجد فواتير ضمن هذه الفترة.</td></tr>`;
}

// ================= الطلبات (تأكيد / تسليم / رفض وإرجاع المخزون) =================
function renderOrders() {
  const statuses = ['بانتظار التأكيد', 'مؤكد - قيد التجهيز', 'تم التسليم', 'مرفوض - ملغي'];
  const body = document.getElementById('adminOrdersBody');
  body.innerHTML = adminState.orders.length
    ? adminState.orders.slice().reverse().map(o => {
        const orderId = o['رقم الفاتورة / الطلب'];
        const phone = String(o['رقم الواتساب'] || '').replace(/\D/g, '');
        const waMsg = encodeURIComponent(`مرحباً ${o['اسم الزبون'] || ''}، بخصوص طلبك رقم ${orderId} من متجر شببلك.`);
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
            <td>${Number(o['المبلغ الإجمالي'] || 0).toLocaleString('ar-SY')}</td>
            <td>
              <select class="form-control" style="padding:4px 8px; font-size:0.78rem;" onchange="changeOrderStatus('${orderId}', this.value)">
                ${statuses.map(s => `<option value="${s}" ${o['حالة الطلب'] === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </td>
            <td>${phone ? `<a class="btn btn-gold" style="padding:4px 8px; font-size:0.75rem;" href="${waLink}" target="_blank" rel="noopener">واتساب</a>` : '—'}</td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="8" style="text-align:center; color:var(--text-muted);">لا توجد طلبات حالياً.</td></tr>`;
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
      body: JSON.stringify({ action: 'updateOrderStatus', orderId, status, adminEmail: creds.email, adminPass: creds.pass })
    });
    const data = await res.json();
    if (data.success) { showToast(`تم تحديث حالة الطلب ${orderId}`); loadDashboardData(); }
    else showToast(data.message || 'تعذر التحديث');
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
      body: JSON.stringify({ action: 'addCategory', name: name.trim(), adminEmail: creds.email, adminPass: creds.pass })
    });
    const data = await res.json();
    if (data.success) { showToast('تمت إضافة التصنيف بنجاح'); loadDashboardData(); }
  } catch (e) { showToast('تعذر إضافة التصنيف'); }
}

function renderProducts() {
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
          <button class="btn btn-blue" style="padding:4px 8px; font-size:0.75rem;" onclick="startEditProduct('${id}')">تعديل</button>
          <button class="btn btn-outline" style="padding:4px 8px; font-size:0.75rem; color:var(--danger); border-color:var(--danger);" onclick="confirmDeleteProduct('${id}', '${(p['اسم الموديل'] || '').replace(/'/g, '')}')">حذف</button>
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
        adminEmail: creds.email,
        adminPass: creds.pass,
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
      body: JSON.stringify({ action: 'deleteProduct', productId, adminEmail: creds.email, adminPass: creds.pass })
    });
    const data = await res.json();
    if (data.success) { showToast('تم حذف المنتج بنجاح'); loadDashboardData(); }
    else showToast(data.message || 'تعذر الحذف');
  } catch (e) { showToast('خطأ في الاتصال بالخادم'); }
}

// ================= الصيانة =================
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
      note.textContent = 'لم يُعثر على حساب مسجل بهذا الرقم';
    }
  } catch (e) {}
}

async function submitNewRepair() {
  const creds = getAdminCreds();
  const model = document.getElementById('rModel').value.trim();
  if (!model) { showToast('أدخل موديل الجهاز'); return; }
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'addRepairTicket',
        adminEmail: creds.email,
        adminPass: creds.pass,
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
    if (data.success) { showToast(`تم تسجيل الجهاز بكود: ${data.code}`); adminState.linkedCustomerId = ''; loadDashboardData(); }
  } catch (e) { showToast('تعذر تسجيل الصيانة'); }
}

function renderRepairs() {
  const statuses = ['تم الاستلام - قيد الفحص', 'بانتظار موافقة الزبون على الكلفة', 'قيد الصيانة', 'جاهز للاستلام', 'تم التسليم'];
  document.getElementById('adminRepairsBody').innerHTML = adminState.repairs.slice().reverse().map(r => {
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
      </tr>`;
  }).join('');
}

async function changeRepairStatus(code, status) {
  const creds = getAdminCreds();
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'updateRepairStatus', code, status, adminEmail: creds.email, adminPass: creds.pass })
    });
    const data = await res.json();
    if (data.success) { showToast(status === 'جاهز للاستلام' ? 'تم التحديث وإرسال إشعار للزبون' : 'تم تحديث الحالة'); loadDashboardData(); }
  } catch (e) { showToast('فشل تحديث الحالة'); }
}

// ================= الإعدادات =================
async function saveExchangeRate() {
  const creds = getAdminCreds();
  const rate = Number(document.getElementById('sExchangeRate').value);
  if (!rate || rate <= 0) { showToast('أدخل سعر صرف صحيح'); return; }
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'updateExchangeRate', rate, adminEmail: creds.email, adminPass: creds.pass })
    });
    const data = await res.json();
    if (data.success) showToast(`تم تحديث سعر الصرف إلى ${rate}`);
    else showToast(data.message || 'غير مصرح لك');
  } catch (e) { showToast('تعذر تحديث سعر الصرف'); }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2800);
}
