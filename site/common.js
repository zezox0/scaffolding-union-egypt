// أدوات مشتركة بين صفحة الأعضاء ولوحة الإدارة
window.U = (() => {
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const GOVS = ['القاهرة','الجيزة','الإسكندرية','القليوبية','الشرقية','الدقهلية','الغربية','المنوفية','البحيرة','كفر الشيخ','دمياط','بورسعيد','الإسماعيلية','السويس','الفيوم','بني سويف','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','الوادي الجديد','مطروح','شمال سيناء','جنوب سيناء'];
  const ST = { pending: ['قيد المراجعة','p'], approved: ['مقبول','a'], rejected: ['مرفوض','r'] };
  const digits = s => String(s || '')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/\D/g, '');
  const norm = s => String(s || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase().trim();
  const day = iso => iso ? new Date(iso).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  const emblem = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#fff"/><circle cx="50" cy="50" r="45" fill="none" stroke="#b08433" stroke-width="4"/><circle cx="50" cy="50" r="38" fill="none" stroke="#d9bd7e" stroke-width="1.2"/><g stroke="#1b1913" stroke-width="4" stroke-linecap="round"><path d="M32 24v54M50 22v56M68 24v54"/><path d="M26 38h48M26 56h48M26 74h48" stroke="#b08433"/><path d="M32 74L50 56M50 56L68 38" stroke-width="2.5"/></g></svg>`;
  // اللوجو: حط ملف logo.png جنب الصفحات. لو مش موجود، يظهر الشعار الافتراضي.
  const LOGO = 'logo.png';
  let logoOk = null;
  const logoReady = new Promise(r => { const i = new Image(); i.onload = () => { logoOk = true; r(); }; i.onerror = () => { logoOk = false; r(); }; i.src = LOGO; });
  const logoHTML = () => logoOk ? `<img src="${LOGO}" alt="">` : emblem();
  logoReady.then(() => document.querySelectorAll('[data-logo]').forEach(el => el.innerHTML = logoHTML()));

  const sb = () => {
    const c = window.APP_CONFIG || {};
    if (!c.SUPABASE_URL || !c.SUPABASE_ANON_KEY || !window.supabase) return null;
    return window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY);
  };

  // كود التحقق: بيفتح verify.html على نفس الموقع
  const verifyURL = id => new URL('verify.html', location.href.split('#')[0].split('?')[0]).href + '#' + id;
  const makeQR = id => { const q = window.qrcode(0, 'L'); q.addData(verifyURL(id)); q.make(); return q; };
  const qrSVG = id => id && window.qrcode ? makeQR(id).createSvgTag({ cellSize: 4, margin: 0, scalable: true }) : '';

  // m: {id, name, job, gov, nid, card_no, decided_at}, photoUrl: رابط الصورة الشخصية
  const cardHTML = (m, photoUrl) => `<div class="card"><div class="c-top"><div class="lg" data-logo>${logoHTML()}</div><div><b>نقابة سقالات مصر</b><span>كارنيه عضوية</span></div><div class="qr">${qrSVG(m.id)}</div></div>
    <div class="c-body"><img src="${esc(photoUrl)}" alt="" crossorigin="anonymous"><dl>
    <dt>الاسم</dt><dd>${esc(m.name)}</dd><dt>الوظيفة</dt><dd>${esc(m.job)}</dd>
    <dt>المحافظة</dt><dd>${esc(m.gov)}</dd><dt>الرقم القومي</dt><dd dir="ltr" style="text-align:right">${esc(m.nid)}</dd></dl></div>
    <div class="c-foot"><span>رقم العضوية ${esc(m.card_no || '—')}</span><span>${esc(day(m.decided_at))}</span></div></div>`;

  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; });

  // يرسم الكارنيه على canvas وينزله صورة PNG
  async function downloadCardPNG(m, photoUrl) {
    const W = 1012, H = 638, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    await document.fonts.ready; await logoReady;
    const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
    g.fillStyle = '#fff'; rr(0, 0, W, H, 30); g.fill();
    g.strokeStyle = '#c9a14f'; g.lineWidth = 4; rr(2, 2, W - 4, H - 4, 28); g.stroke();
    g.strokeStyle = '#d9bd7e'; g.lineWidth = 2; rr(16, 16, W - 32, H - 32, 20); g.stroke();
    const logo = await loadImg(logoOk ? LOGO : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(emblem())).catch(() => null);
    if (logo) g.drawImage(logo, W - 190, 40, 130, 130);
    g.direction = 'rtl'; g.textAlign = 'right';
    g.fillStyle = '#1b1913'; g.font = '700 46px "Reem Kufi",Cairo,sans-serif'; g.fillText('نقابة سقالات مصر', W - 210, 100);
    g.fillStyle = '#8a6420'; g.font = '700 26px Cairo,sans-serif'; g.fillText('كارنيه عضوية', W - 210, 145);
    if (m.id && window.qrcode) {
      const q = makeQR(m.id), n = q.getModuleCount(), cell = Math.floor(172 / n), ox = 50, oy = 36;
      g.fillStyle = '#1b1913';
      for (let r = 0; r < n; r++) for (let c2 = 0; c2 < n; c2++) if (q.isDark(r, c2)) g.fillRect(ox + c2 * cell, oy + r * cell, cell, cell);
    }
    const pw = 230, ph = 288, px = W - 60 - pw, py = 220, tx = px - 36;
    g.fillStyle = '#f4efe3'; g.fillRect(px, py, pw, ph);
    const p = await loadImg(photoUrl).catch(() => null);
    if (p) { const s = Math.max(pw / p.width, ph / p.height), sw = pw / s, sh = ph / s; g.drawImage(p, (p.width - sw) / 2, (p.height - sh) / 2, sw, sh, px, py, pw, ph); }
    g.strokeStyle = '#c9a14f'; g.lineWidth = 4; g.strokeRect(px, py, pw, ph);
    let y = 246;
    [['الاسم', m.name], ['الوظيفة', m.job], ['المحافظة', m.gov], ['الرقم القومي', m.nid]].forEach(([k, v]) => {
      g.fillStyle = '#8a6420'; g.font = '600 22px Cairo,sans-serif'; g.fillText(k, tx, y);
      g.fillStyle = '#1b1913'; g.font = '700 32px Cairo,sans-serif'; g.fillText(String(v || ''), tx, y + 38, tx - 60);
      y += 70;
    });
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#b08433'); gr.addColorStop(.5, '#e3c27a'); gr.addColorStop(1, '#b08433');
    g.save(); rr(0, 0, W, H, 30); g.clip(); g.fillStyle = gr; g.fillRect(0, H - 76, W, 76); g.restore();
    g.fillStyle = '#1b1913'; g.font = '800 28px Cairo,sans-serif';
    g.fillText('رقم العضوية ' + (m.card_no || ''), W - 60, H - 28);
    g.textAlign = 'left'; g.fillText(day(m.decided_at), 60, H - 28);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'كارنيه-' + (m.card_no || '') + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // يطبع كارنيه أو مجموعة كارنيهات لوحدهم
  function printCard(html) {
    let pa = $('#printArea');
    if (!pa) { pa = document.createElement('div'); pa.id = 'printArea'; document.body.appendChild(pa); }
    pa.innerHTML = html;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    // نستنى الصور تحمّل قبل الطباعة
    return Promise.all([...pa.querySelectorAll('img')].map(i => i.decode().catch(() => {}))).then(() => window.print());
  }

  // يصغّر الصورة لـ JPEG قبل الرفع
  async function shrink(file, max) {
    const bm = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height);
    return await new Promise((r, j) => c.toBlob(b => b ? r(b) : j(new Error('encode')), 'image/jpeg', .85));
  }

  const fillGovs = sel => sel.insertAdjacentHTML('beforeend', GOVS.map(g => `<option>${g}</option>`).join(''));

  return { verifyURL, $, esc, GOVS, ST, digits, norm, day, emblem, logoHTML, logoReady, sb, cardHTML, downloadCardPNG, printCard, shrink, fillGovs };
})();
