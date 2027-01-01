// توليد بطاقة جهاز صيانة واحدة (تُستخدم للبحث ولقسم أجهزتي)
function buildRepairCardHtml(t, isLoggedIn) {
  const status = String(t['حالة الصيانة الحالية'] || '');
  const code = String(t['كود المتابعة'] || '');
  const steps = ['تم الاستلام - قيد الفحص', 'بانتظار موافقة الزبون على الكلفة', 'قيد الصيانة', 'جاهز للاستلام', 'تم التسليم'];
  const curIdx = steps.findIndex(s => status.includes(s));

  let approvalHtml = '';
  if (status.includes('بانتظار موافقة الزبون')) {
    if (isLoggedIn) {
      approvalHtml = `
        <div style="margin-top:10px; padding:10px; border-radius:10px; background:var(--bg-input); border:1px solid var(--gold);">
          <p style="font-size:0.84rem; font-weight:700; margin-bottom:8px;">الكلفة المقترحة: ${t['السعر النهائي للزبون'] || 0}$ — هل توافق على البدء بالصيانة؟</p>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn btn-gold" style="flex:1;" onclick="respondRepairApproval('${code}', true)">✅ موافق، ابدأ الصيانة</button>
            <button class="btn btn-outline" style="flex:1; color:var(--danger); border-color:var(--danger);" onclick="respondRepairApproval('${code}', false)">❌ غير موافق</button>
          </div>
        </div>`;
    } else {
      approvalHtml = `
        <div style="margin-top:10px; padding:10px; border-radius:10px; background:var(--bg-input); border:1px solid var(--blue);">
          <p style="font-size:0.84rem; font-weight:700; margin-bottom:8px;">جهازك بانتظار موافقتك على الكلفة (${t['السعر النهائي للزبون'] || 0}$).</p>
          <button class="btn btn-blue" style="width:100%;" onclick="openModal('authModal')">سجّل دخولك للموافقة أو الرفض</button>
        </div>`;
    }
  }

  return `
    <div style="border:1px solid var(--border-color); border-radius:12px; padding:12px; margin-bottom:10px; background:var(--bg-card);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
        <div style="font-weight:800;">${t['نوع الجهاز'] || ''} - ${t['الموديل'] || ''}</div>
        <span style="font-size:0.78rem; color:var(--gold); font-weight:700;">كود: ${code}</span>
      </div>
      <div style="font-size:0.82rem; color:var(--text-muted); margin-bottom:6px;">
        الكلفة: <strong>${t['السعر النهائي للزبون'] || 0}$</strong> | الحالة: <strong>${status}</strong>
      </div>
      <div class="repair-steps">
        ${steps.map((s, i) => `<div class="step-row ${i < curIdx ? 'done' : (i === curIdx ? 'current' : '')}">${i < curIdx ? '✅' : (i === curIdx ? '🔵' : '⚪')} ${s}</div>`).join('')}
      </div>
      ${status.includes('مرفوض من الزبون') ? `<p style="color:var(--danger); font-weight:700; margin-top:8px; font-size:0.84rem;">تم تسجيل عدم موافقتك، يرجى مراجعة المحل لاستلام الجهاز.</p>` : ''}
      ${approvalHtml}
    </div>
  `;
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
      repairsBox.innerHTML = data.repairs.length
        ? data.repairs.slice().reverse().map(r => buildRepairCardHtml(r, true)).join('')
        : 'لا توجد أجهزة صيانة مسجلة حالياً.';
    }
  } catch (e) {}
}
