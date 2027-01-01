/**
 * منطق واجهة الزبون - متجر وتطبيق شببلك | SHABABLIK
 */

const state = {
  settings: { exchangeRate: 1, shamCashAccount: '', shamCashQrUrl: '', whatsapp: '', aleppoDeliveryFee: 0 },
  categories: [],
  products: [],
  variants: [],
  cart: [],
  customer: null,
  activeCategory: 'ALL'
};

const { API_URL, STORAGE_KEYS, IMAGE_COMPRESS } = window.STORE_CONFIG;

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  loadLocalState();
  bindEvents();
  fetchStoreData();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  updateThemeIcon(saved);
}

function updateThemeIcon(theme) {
  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(STORAGE_KEYS.THEME, next);
  updateThemeIcon(next);
}

function loadLocalState() {
  try {
    state.cart = JSON.parse(localStorage.getItem(STORAGE_KEYS.CART)) || [];
    state.customer = JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOMER)) || null;
  } catch (e) {
    state.cart = [];
    state.customer = null;
  }
  updateCartBadge();
  renderAccountProfile();
}

function bindEvents() {
  const themeBtn = document.getElementById('themeToggleBtn');
  if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

  const aboutBtn = document.getElementById('aboutBtn');
  if (aboutBtn) aboutBtn.addEventListener('click', () => openModal('aboutModal'));

  const headerAuthBtn = document.getElementById('headerAuthBtn');
  if (headerAuthBtn) {
    headerAuthBtn.addEventListener('click', () => {
      if (state.customer) {
        switchTab('account');
        loadCustomerHistory();
      } else {
        openModal('authModal');
      }
    });
  }

  const searchInput = document.getElementById('homeSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      renderProducts(e.target.value.trim(), 'homeProductsGrid', false);
    });
  }
}

function fixDriveImageUrl(url) {
  if (!url) return './logo.jpg';
  const match = String(url).match(/id=([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1000`;
  return url;
}

function renderHomeAds(settings) {
  const wrap = document.getElementById('homeAdsBanner');
  if (!wrap || !settings) return;
  const ads = [];
  if (settings.ad1Url) ads.push({ text: settings.ad1Text || 'إعلان مميز', url: settings.ad1Url });
  if (settings.ad2Url) ads.push({ text: settings.ad2Text || 'إعلان مميز', url: settings.ad2Url });

  if (!ads.length) { wrap.classList.add('hidden'); return; }
  wrap.style.gridTemplateColumns = ads.length === 2 ? '1fr 1fr' : '1fr';
  wrap.innerHTML = ads.map(a => `
    <a href="${a.url}" target="_blank" rel="noopener"
       style="display:flex; align-items:center; justify-content:center; height:44px; padding:0 10px; border-radius:10px; background:linear-gradient(135deg,#0B0D10,#1e242d); color:var(--gold); border:1px solid var(--gold); font-size:0.8rem; font-weight:700; text-decoration:none; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
      📢 ${a.text}
    </a>`).join('');
  wrap.classList.remove('hidden');
}

async function fetchStoreData() {
  try {
    const res = await fetch(`${API_URL}?action=getStoreData`);
    const data = await res.json();
    if (!data.success) return;

    state.settings = data.settings || state.settings;
    state.categories = data.categories || [];
    state.products = data.products || [];
    state.variants = data.variants || [];

    if (data.settings) {
      if (data.settings.shamCashAccount) document.getElementById('shamCashAccountText').textContent = data.settings.shamCashAccount;
      if (data.settings.shamCashQrUrl) {
        const qrImg = document.getElementById('shamCashQrImg');
        qrImg.src = fixDriveImageUrl(data.settings.shamCashQrUrl);
        qrImg.classList.remove('hidden');
      }
      if (data.settings['عنوان المحل']) document.getElementById('storeAddressText').textContent = data.settings['عنوان المحل'];
      if (data.settings['من نحن']) document.getElementById('aboutText').textContent = data.settings['من نحن'];
      if (data.settings['رابط خريطة جوجل']) {
        const mapBtn = document.getElementById('storeMapLink');
        mapBtn.href = data.settings['رابط خريطة جوجل'];
        mapBtn.classList.remove('hidden');
      }
      renderHomeAds(data.settings);
    }

    renderCategoriesChips();
    renderProducts('', 'homeProductsGrid', false);
    renderProducts('', 'catProductsGrid', false);
    renderProducts('', 'offersProductsGrid', true);

    if (state.customer && (state.customer.customerId || state.customer.phone)) {
      loadCustomerHistory();
    }
  } catch (err) {
    showToast('تعذر الاتصال بقاعدة البيانات حالياً');
  }
}

function formatSYP(usd) {
  const syp = Math.round(Number(usd || 0) * (Number(state.settings.exchangeRate) || 1));
  return `${syp.toLocaleString('ar-SY')} ل.س`;
}

function getProductVariant(productId) {
  return state.variants.find(v => String(v['رقم المنتج']) === String(productId)) || null;
}

function renderCategoriesChips() {
  const wrap = document.getElementById('categoriesChips');
  if (!wrap) return;
  let html = `<button class="btn ${state.activeCategory === 'ALL' ? 'btn-blue' : 'btn-outline'}" onclick="selectCategory('ALL')">الكل</button>`;
  state.categories.forEach(c => {
    html += `<button class="btn ${state.activeCategory === c['رقم التصنيف'] ? 'btn-blue' : 'btn-outline'}" onclick="selectCategory('${c['رقم التصنيف']}')">${c['اسم التصنيف']}</button>`;
  });
  wrap.innerHTML = html;
}

function selectCategory(catId) {
  state.activeCategory = catId;
  renderCategoriesChips();
  renderProducts('', 'catProductsGrid', false, catId);
}

function filterAndShowCategory(keyword) {
  switchTab('categories');
  renderProducts(keyword === 'ALL' ? '' : keyword, 'catProductsGrid', false);
}

function renderProducts(query, containerId, onlyOffers, catId = 'ALL') {
  const grid = document.getElementById(containerId);
  if (!grid) return;

  const q = (query || '').toLowerCase();
  const list = state.products.filter(p => {
    const isOffer = String(p['قسم العرض / ضمن العروض؟']).trim() === 'نعم';
    const isUsed = String(p['الحالة'] || '').includes('مستعمل');
    if (onlyOffers && !isOffer && !isUsed) return false;
    if (catId !== 'ALL' && String(p['رقم التصنيف']) !== String(catId)) return false;
    if (q) {
      const hay = `${p['اسم الموديل'] || ''} ${p['الماركة'] || ''} ${p['الوصف والمواصفات'] || ''}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  if (list.length === 0) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center; color:var(--text-muted);">لا توجد منتجات مطابقة حالياً.</div>`;
    return;
  }

  grid.innerHTML = list.map(p => {
    const v = getProductVariant(p['رقم المنتج']);
    const baseUSD = v ? Number(v['سعر البيع (دولار)']) : 0;
    const offerUSD = Number(p['سعر العرض (دولار)']) || 0;
    const finalUSD = offerUSD > 0 && offerUSD < baseUSD ? offerUSD : baseUSD;
    const isUsed = String(p['الحالة'] || '').includes('مستعمل');
    const imgUrl = fixDriveImageUrl(p['رابط الصورة']);

    let badge = '';
    if (offerUSD > 0 && offerUSD < baseUSD) badge = `<span class="badge badge-offer">عرض</span>`;
    else if (isUsed) badge = `<span class="badge badge-used">مستعمل</span>`;
    else badge = `<span class="badge badge-new">جديد</span>`;

    return `
      <div class="product-card">
        <div class="product-img-box">
          ${badge}
          <img src="${imgUrl}" alt="${p['اسم الموديل']}" loading="lazy" onerror="this.src='./logo.jpg'" />
        </div>
        <div class="product-info">
          <div class="product-title">${p['اسم الموديل'] || ''}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${p['الماركة'] || ''} ${p['نسبة البطارية / ملاحظات شكلية'] ? '• ' + p['نسبة البطارية / ملاحظات شكلية'] : ''}</div>
          <div>
            <span class="product-price">${formatSYP(finalUSD)}</span>
            ${offerUSD > 0 && offerUSD < baseUSD ? `<span class="product-price-old">${formatSYP(baseUSD)}</span>` : ''}
          </div>
          <button class="btn btn-gold" style="margin-top:auto; padding:8px; font-size:0.82rem;" onclick="addToCart('${p['رقم المنتج']}', ${finalUSD})">إضافة للسلة</button>
        </div>
      </div>
    `;
  }).join('');
}

function addToCart(productId, priceUSD) {
  const p = state.products.find(x => String(x['رقم المنتج']) === String(productId));
  if (!p) return;
  const v = getProductVariant(productId);
  const existing = state.cart.find(i => i.productId === productId);
  if (existing) existing.qty += 1;
  else state.cart.push({ productId, variantId: v ? v['رقم الخيار (Variant_ID)'] : '', name: p['اسم الموديل'], salePriceUSD: priceUSD, qty: 1 });
  saveCart();
  showToast('تمت الإضافة إلى السلة');
}

function saveCart() {
  localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(state.cart));
  updateCartBadge();
  renderCart();
}

function updateCartBadge() {
  const totalQty = state.cart.reduce((s, i) => s + i.qty, 0);
  const badge = document.getElementById('cartBadge');
  if (!badge) return;
  badge.textContent = totalQty;
  badge.classList.toggle('hidden', totalQty === 0);
}

function renderCart() {
  const list = document.getElementById('cartItemsList');
  const summary = document.getElementById('cartSummaryBox');
  if (!list || !summary) return;
  if (state.cart.length === 0) {
    list.innerHTML = `<p style="font-size:0.84rem; color:var(--text-muted);">السلة فارغة حالياً.</p>`;
    summary.classList.add('hidden');
    return;
  }
  let totalUSD = 0;
  list.innerHTML = state.cart.map((item, idx) => {
    totalUSD += item.salePriceUSD * item.qty;
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px solid var(--border-color);">
        <div>
          <div style="font-weight:700; font-size:0.88rem;">${item.name}</div>
          <div style="font-size:0.78rem; color:var(--blue);">${formatSYP(item.salePriceUSD)} × ${item.qty}</div>
        </div>
        <button class="btn btn-outline" style="padding:4px 9px;" onclick="removeFromCart(${idx})">حذف</button>
      </div>`;
  }).join('');
  document.getElementById('cartTotalText').textContent = formatSYP(totalUSD);
  summary.classList.remove('hidden');
}

function removeFromCart(idx) {
  state.cart.splice(idx, 1);
  saveCart();
}

function openCheckoutModal() {
  if (!state.customer) {
    showToast('الرجاء تسجيل الدخول أولاً لإتمام الطلب');
    openModal('authModal');
    return;
  }
  document.getElementById('coAddress').value = state.customer.address || '';
  updateCheckoutTotal();
  toggleShamCashFields();
  openModal('checkoutModal');
}

function toggleShamCashFields() {
  const pay = document.getElementById('coPayment').value;
  document.getElementById('shamCashBox').classList.toggle('hidden', pay !== 'شام كاش');
}

function updateCheckoutTotal() {
  const totalUSD = state.cart.reduce((s, i) => s + i.salePriceUSD * i.qty, 0);
  const itemsSYP = Math.round(totalUSD * (Number(state.settings.exchangeRate) || 1));
  document.getElementById('coSummaryLine').textContent =
    `سعر المنتجات: ${itemsSYP.toLocaleString('ar-SY')} ل.س (+ أجور التوصيل تُحدّد حسب الموقع وتُؤكّد عبر واتساب)`;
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

async function submitOrder() {
  const btn = document.getElementById('submitOrderBtn');
  const paymentMethod = document.getElementById('coPayment').value;
  const region = document.getElementById('coRegion').value;
  let receiptBase64 = '';
  const receiptInput = document.getElementById('coReceiptFile');
  if (paymentMethod === 'شام كاش' && receiptInput.files && receiptInput.files[0]) {
    receiptBase64 = await compressImageToWebP(receiptInput.files[0]);
  }
  btn.disabled = true;
  btn.textContent = 'جاري الإرسال...';
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'createOrder', source: 'الموقع',
        customerId: state.customer.customerId, customerName: state.customer.name,
        whatsapp: state.customer.phone, region,
        address: document.getElementById('coAddress').value.trim(),
        paymentMethod, shamCashRef: document.getElementById('coShamRef').value.trim(),
        receiptBase64, shippingFee: 0,
        notes: document.getElementById('coNotes').value.trim(), items: state.cart
      })
    });
    const data = await res.json();
    if (data.success) {
      state.cart = [];
      saveCart();
      closeModal('checkoutModal');
      showToast(`تم إرسال طلبك! رقم الطلب: ${data.orderId}`);
      loadCustomerHistory();
    } else showToast('حدث خطأ أثناء إرسال الطلب');
  } catch (err) { showToast('تعذر إرسال الطلب، تحقق من الإنترنت'); }
  finally { btn.disabled = false; btn.textContent = 'تأكيد الطلب'; }
}

// بطاقة صيانة مطوية وأنيقة للزبون (السعر بالليرة السورية فقط)
function buildRepairCardHtml(t, isLoggedIn) {
  const status = String(t['حالة الصيانة الحالية'] || '');
  const code = String(t['كود المتابعة'] || '');
  const priceUSD = Number(t['السعر النهائي للزبون'] || 0);
  const priceSYP = Number(t['السعر النهائي (ليرة سورية)']) || Math.round(priceUSD * (Number(state.settings.exchangeRate) || 1));
  const priceText = `${priceSYP.toLocaleString('ar-SY')} ل.س`;

  const steps = ['تم الاستلام - قيد الفحص', 'بانتظار موافقة الزبون على الكلفة', 'قيد الصيانة', 'جاهز للاستلام', 'تم التسليم'];
  const curIdx = steps.findIndex(s => status.includes(s));

  let statusColor = 'var(--blue)';
  if (status.includes('جاهز')) statusColor = 'var(--success)';
  else if (status.includes('مرفوض')) statusColor = 'var(--danger)';
  else if (status.includes('بانتظار موافقة')) statusColor = 'var(--gold)';

  let approvalHtml = '';
  if (status.includes('بانتظار موافقة الزبون')) {
    approvalHtml = isLoggedIn
      ? `<div style="margin-top:8px; padding:8px; border-radius:8px; background:var(--bg-input); border:1px solid var(--gold);">
           <p style="font-size:0.82rem; font-weight:700; margin-bottom:6px;">الكلفة المقترحة: ${priceText} — هل توافق؟</p>
           <div style="display:flex; gap:6px;">
             <button class="btn btn-gold" style="flex:1; padding:6px; font-size:0.8rem;" onclick="respondRepairApproval('${code}', true)">✅ موافق</button>
             <button class="btn btn-outline" style="flex:1; padding:6px; font-size:0.8rem; color:var(--danger); border-color:var(--danger);" onclick="respondRepairApproval('${code}', false)">❌ رفض</button>
           </div>
         </div>`
      : `<button class="btn btn-blue" style="width:100%; margin-top:8px; padding:6px; font-size:0.8rem;" onclick="openModal('authModal')">سجّل دخولك للموافقة أو الرفض</button>`;
  }

  return `
    <details style="border:1px solid var(--border-color); border-radius:10px; padding:10px 12px; margin-bottom:8px; background:var(--bg-card);">
      <summary style="cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div>
          <strong style="font-size:0.9rem;">${t['نوع الجهاز'] || ''} - ${t['الموديل'] || ''}</strong>
          <div style="font-size:0.78rem; color:${statusColor}; font-weight:700;">${status}</div>
        </div>
        <div style="text-align:left; font-size:0.76rem; color:var(--text-muted);">
          <div>كود: <strong>${code}</strong></div>
          <div style="color:var(--blue); font-weight:700;">${priceText} ▾</div>
        </div>
      </summary>
      <div style="margin-top:10px; padding-top:8px; border-top:1px solid var(--border-color);">
        <div class="repair-steps">
          ${steps.map((s, i) => `<div class="step-row ${i < curIdx ? 'done' : (i === curIdx ? 'current' : '')}" style="font-size:0.78rem;">${i < curIdx ? '✅' : (i === curIdx ? '🔵' : '⚪')} ${s}</div>`).join('')}
        </div>
        ${status.includes('مرفوض من الزبون') ? `<p style="color:var(--danger); font-weight:700; margin-top:8px; font-size:0.82rem;">تم تسجيل عدم موافقتك، يرجى مراجعة المحل لاستلام الجهاز.</p>` : ''}
        ${approvalHtml}
      </div>
    </details>`;
}

async function trackRepairTicket() {
  const query = document.getElementById('repairCodeInput').value.trim();
  const box = document.getElementById('repairResultBox');
  if (!query) { showToast('أدخل كود الصيانة أو رقم الهاتف أولاً'); return; }

  box.innerHTML = `<p style="font-size:0.84rem;">جاري البحث...</p>`;
  try {
    const res = await fetch(`${API_URL}?action=trackRepair&code=${encodeURIComponent(query)}`);
    const data = await res.json();
    if (!data.success) {
      box.innerHTML = `<p style="color:var(--danger); font-size:0.86rem;">${data.message}</p>`;
      return;
    }
    box.innerHTML = buildRepairCardHtml(data.ticket, !!state.customer);
  } catch (err) {
    box.innerHTML = `<p style="color:var(--danger); font-size:0.86rem;">تعذر الاتصال حالياً.</p>`;
  }
}

async function respondRepairApproval(code, approved) {
  if (!state.customer) {
    showToast('سجّل دخولك أولاً للموافقة أو الرفض');
    openModal('authModal');
    return;
  }
  const msg = approved ? 'تأكيد الموافقة والبدء بصيانة الجهاز؟' : 'تأكيد عدم الموافقة وإلغاء الصيانة؟';
  if (!confirm(msg)) return;
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'customerConfirmRepair', code, approved })
    });
    const data = await res.json();
    if (data.success) {
      showToast(approved ? 'تم تأكيد موافقتك وبدء الصيانة' : 'تم تسجيل رفضك للصيانة');
      loadCustomerHistory();
      const searchBox = document.getElementById('repairResultBox');
      if (searchBox && searchBox.innerHTML.trim()) trackRepairTicket();
    } else {
      showToast(data.message || 'حدث خطأ');
    }
  } catch (e) {
    showToast('تعذر الاتصال بالخادم');
  }
}

async function saveCustomerAuth() {
  const name = document.getElementById('authName').value.trim();
  const email = document.getElementById('authEmail').value.trim();
  const phone = document.getElementById('authPhone').value.trim();
  const address = document.getElementById('authAddress').value.trim();
  if (!name || !email || !phone) {
    showToast('الرجاء تعبئة الاسم والإيميل ورقم الهاتف');
    return;
  }
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'upsertCustomer', name, email, phone, address })
    });
    const data = await res.json();
    if (data.success) {
      state.customer = { customerId: data.customerId, name, email, phone, address, joinedAt: data.joinedAt };
      localStorage.setItem(STORAGE_KEYS.CUSTOMER, JSON.stringify(state.customer));
      renderAccountProfile();
      loadCustomerHistory();
      closeModal('authModal');
      showToast('تم حفظ بياناتك بنجاح');
    }
  } catch (err) { showToast('تعذر حفظ الحساب حالياً'); }
}

function openEditProfileModal() {
  if (!state.customer) { openModal('authModal'); return; }
  document.getElementById('authName').value = state.customer.name || '';
  document.getElementById('authEmail').value = state.customer.email || '';
  document.getElementById('authPhone').value = state.customer.phone || '';
  document.getElementById('authAddress').value = state.customer.address || '';
  openModal('authModal');
}

function logoutCustomer() {
  if (!confirm('تسجيل الخروج من حسابك؟')) return;
  localStorage.removeItem(STORAGE_KEYS.CUSTOMER);
  state.customer = null;
  renderAccountProfile();
  const ordersBox = document.getElementById('myOrdersList');
  if (ordersBox) ordersBox.textContent = 'سجّل دخولك لعرض طلباتك.';
  const repairsBox = document.getElementById('myRepairsList');
  if (repairsBox) repairsBox.textContent = 'سجّل دخولك لعرض أجهزتك.';
  showToast('تم تسجيل الخروج');
}

function renderAccountProfile(stats = null) {
  const box = document.getElementById('accountProfileBox');
  const btn = document.getElementById('headerAuthBtn');
  if (!btn || !box) return;
  if (!state.customer) {
    btn.textContent = 'دخول';
    box.innerHTML = `<button class="btn btn-blue" style="width:100%;" onclick="openModal('authModal')">تسجيل الدخول / إنشاء حساب</button>`;
    return;
  }
  btn.textContent = state.customer.name.split(' ')[0];

  const joinedDate = state.customer.joinedAt ? new Date(state.customer.joinedAt) : null;
  const daysSince = joinedDate && !isNaN(joinedDate) ? Math.max(1, Math.floor((Date.now() - joinedDate.getTime()) / 86400000)) : '—';
  const ordersCount = stats ? stats.ordersCount : '—';
  const repairsCount = stats ? stats.repairsCount : '—';

  box.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:12px; text-align:center;">
      <div style="background:var(--bg-input); padding:10px; border-radius:10px;">
        <div style="font-size:1.1rem; font-weight:800; color:var(--gold);">${daysSince}</div>
        <div style="font-size:0.72rem; color:var(--text-muted);">يوم معنا</div>
      </div>
      <div style="background:var(--bg-input); padding:10px; border-radius:10px;">
        <div style="font-size:1.1rem; font-weight:800; color:var(--blue);">${ordersCount}</div>
        <div style="font-size:0.72rem; color:var(--text-muted);">مشترياتك</div>
      </div>
      <div style="background:var(--bg-input); padding:10px; border-radius:10px;">
        <div style="font-size:1.1rem; font-weight:800; color:var(--success);">${repairsCount}</div>
        <div style="font-size:0.72rem; color:var(--text-muted);">صيانة</div>
      </div>
    </div>
    <div style="font-size:0.86rem; line-height:1.7;">
      <div><strong>الاسم:</strong> ${state.customer.name}</div>
      <div><strong>الهاتف:</strong> ${state.customer.phone}</div>
      <div><strong>البريد:</strong> ${state.customer.email}</div>
    </div>
    <div style="display:flex; gap:8px; margin-top:10px;">
      <button class="btn btn-outline" style="flex:1;" onclick="openEditProfileModal()">تعديل بياناتي</button>
      <button class="btn btn-outline" style="color:var(--danger); border-color:var(--danger);" onclick="logoutCustomer()">خروج</button>
    </div>
  `;
}

async function loadCustomerHistory() {
  if (!state.customer) return;
  try {
    const url = `${API_URL}?action=getCustomerHistory&customerId=${encodeURIComponent(state.customer.customerId || '')}&phone=${encodeURIComponent(state.customer.phone || '')}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data.success) return;

    if (data.joinedAt && !state.customer.joinedAt) {
      state.customer.joinedAt = data.joinedAt;
      localStorage.setItem(STORAGE_KEYS.CUSTOMER, JSON.stringify(state.customer));
    }

    renderAccountProfile({
      ordersCount: (data.orders || []).length,
      repairsCount: (data.repairs || []).length
    });

    const ordersBox = document.getElementById('myOrdersList');
    if (ordersBox) {
      ordersBox.innerHTML = data.orders.length
        ? data.orders.slice().reverse().map(o => `<div style="padding:8px 0; border-bottom:1px solid var(--border-color);"><strong>${o['رقم الفاتورة / الطلب']}</strong> — ${o['حالة الطلب']} — ${Number(o['المبلغ الإجمالي'] || 0).toLocaleString('ar-SY')} ل.س</div>`).join('')
        : 'لا توجد طلبات سابقة بعد.';
    }

    const repairsBox = document.getElementById('myRepairsList');
    if (repairsBox) {
      const all = (data.repairs || []).slice().reverse();
      if (!all.length) { repairsBox.innerHTML = 'لا توجد أجهزة صيانة مسجلة حالياً.'; return; }

      const active = all.filter(r => !String(r['حالة الصيانة الحالية']).includes('تم التسليم') && !String(r['حالة الصيانة الحالية']).includes('مرفوض'));
      const done = all.filter(r => String(r['حالة الصيانة الحالية']).includes('تم التسليم') || String(r['حالة الصيانة الحالية']).includes('مرفوض'));

      let html = active.map(r => buildRepairCardHtml(r, true)).join('');
      if (done.length) {
        html += `<details style="margin-top:8px;"><summary style="cursor:pointer; font-size:0.82rem; color:var(--text-muted); font-weight:700;">عرض الأجهزة المنتهية / المرفوضة (${done.length})</summary><div style="margin-top:8px;">${done.map(r => buildRepairCardHtml(r, true)).join('')}</div></details>`;
      }
      repairsBox.innerHTML = html || 'لا توجد أجهزة صيانة حالياً.';
    }
  } catch (e) {}
}

function fillLocationFromGPS(inputId) {
  if (!navigator.geolocation) { showToast('متصفحك لا يدعم تحديد الموقع التلقائي'); return; }
  showToast('جاري تحديد موقعك...');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const el = document.getElementById(inputId);
      if (el) el.value = `https://maps.google.com/?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
      showToast('تم التقاط موقعك بنجاح');
    },
    () => showToast('تعذر الوصول للموقع، يرجى السماح بالصلاحية أو الكتابة يدوياً'),
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-section').forEach(s => s.classList.add('hidden'));
  const target = document.getElementById(`tab-${tabName}`);
  if (target) target.classList.remove('hidden');
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
  if (tabName === 'account' || tabName === 'repair') {
    if (tabName === 'account') renderCart();
    if (state.customer) loadCustomerHistory();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2800);
}
