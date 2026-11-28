/* FUTSAL HUB - Frontend logic (index.html) */
(function () {
  'use strict';

  const API = 'index.php';
  const OPEN = 8, CLOSE = 22;
  const PAY = { qris: 'QRIS', gopay: 'GoPay', ovo: 'OVO', bank: 'Bank Transfer' };
  const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
  const S = {
    user: null, csrf: '', fields: [], pos: null, week: null, avail: null,
    method: 'qris', mine: [], editId: null
  };

  /* ---------- util ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
  const pad = (n) => String(n).padStart(2, '0');
  const hh = (h) => pad(h) + ':00';
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dmy = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
  const show = (el, on) => el.classList.toggle('hide', !on);

  function toast(msg, bad) {
    const t = $('toast');
    t.textContent = msg;
    t.className = 'toast show' + (bad ? ' bad' : '');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.className = 'toast'; }, 4000);
  }

  async function api(action, o = {}) {
    const init = { credentials: 'same-origin', headers: {} };
    if (o.body) {
      init.method = 'POST';
      init.headers['Content-Type'] = 'application/json';
      init.headers['X-CSRF-Token'] = S.csrf;
      init.body = JSON.stringify(o.body);
    }
    try {
      const r = await fetch(API + '?action=' + action + (o.q ? '&' + o.q : ''), init);
      return await r.json();
    } catch (e) {
      return { ok: false, error: 'Tidak dapat terhubung ke server. Buka lewat http://localhost/... dan pastikan Apache & MySQL aktif.' };
    }
  }

  function dist(a, b, c, d) {
    const R = 6371, rad = (x) => x * Math.PI / 180;
    const dLa = rad(c - a), dLo = rad(d - b);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function userPos() {
    if (S.pos) return S.pos;
    const u = S.user;
    if (u && u.lat && u.lng) return { lat: +u.lat, lng: +u.lng };
    return null;
  }
  function getPosition() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) { rej(new Error('Browser tidak mendukung geolocation.')); return; }
      navigator.geolocation.getCurrentPosition(
        (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }),
        (e) => rej(new Error(e.code === 1 ? 'Izin lokasi ditolak.' : 'Lokasi tidak tersedia (gunakan localhost/HTTPS).')),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  /* ---------- session / nav ---------- */
  async function loadMe() {
    const r = await api('me');
    if (r.ok) { S.user = r.user; S.csrf = r.csrf; }
    const u = S.user, adm = u && u.role === 'admin';
    show($('navLogin'), !u);
    show($('navLogout'), !!u);
    show($('navProfile'), !!u);
    show($('navAdmin'), !!adm);
    show($('profile'), !!u);
    show($('admin'), !!adm);
    show($('resLogin'), !u);
    show($('resBox'), !!u);
    if (u) {
      $('navName').textContent = u.name.split(' ')[0];
      $('pName').value = u.name || '';
      $('pEmail').value = u.email || '';
      $('pPhone').value = u.phone || '';
      $('pAddress').value = u.address || '';
      $('pLat').value = u.lat || '';
      $('pLng').value = u.lng || '';
    }
  }

  /* ---------- fields ---------- */
  async function loadFields() {
    const r = await api('fields');
    if (!r.ok) { toast(r.error, true); return; }
    S.fields = r.fields;
    if (!$('bkField').value && S.fields.length) { $('bkField').dataset.init = '1'; }
    renderFields();
  }

  function renderFields() {
    const pos = userPos();
    const list = S.fields.map((f) => Object.assign({}, f, { km: pos ? dist(pos.lat, pos.lng, +f.lat, +f.lng) : null }));
    if (pos) list.sort((a, b) => a.km - b.km);
    const cur = $('bkField').value;
    const opts = S.fields.map((f) => '<option value="' + f.id + '">Field ' + esc(f.code) + ' - ' + esc(f.name) + '</option>').join('');
    $('bkField').innerHTML = opts;
    $('eField').innerHTML = opts;
    if (cur && S.fields.some((f) => String(f.id) === cur)) $('bkField').value = cur;
    $('fieldList').innerHTML = list.map((f) => {
      const sel = String($('bkField').value) === String(f.id) ? ' sel' : '';
      return '<div class="fcard' + sel + '" data-fcard="' + f.id + '">' +
        '<img src="images/' + esc(f.image) + '" alt="" />' +
        '<div class="finfo"><div class="ftop"><b>Field ' + esc(f.code) + ': ' + esc(f.type) + '</b><span class="dot"></span></div>' +
        '<div class="fname">' + esc(f.name) + '</div>' +
        '<div class="fmeta">' + esc(f.location) + '<br />Capacity: ' + esc(f.capacity) + '+' +
        (f.km != null ? ' &#183; <span class="badge blue">' + f.km.toFixed(1) + ' km</span>' : '') + '</div>' +
        '<div class="fprice">' + rp(f.price) + ' / jam</div>' +
        '<div class="fmeta"><a href="https://www.google.com/maps?q=' + esc(f.lat) + ',' + esc(f.lng) + '" rel="noopener"><b>Lihat di Maps &#8250;</b></a> <span class="badge green">Available</span></div>' +
        '</div></div>';
    }).join('');
    updateSummary();
    renderCal();
  }

  async function locate() {
    $('geoStatus').textContent = 'Mencari lokasi Anda...';
    try {
      S.pos = await getPosition();
      $('geoStatus').textContent = 'Lokasi terdeteksi (' + S.pos.lat.toFixed(4) + ', ' + S.pos.lng.toFixed(4) + ') - diurutkan dari terdekat.';
      const near = S.fields.map((f) => ({ id: f.id, km: dist(S.pos.lat, S.pos.lng, +f.lat, +f.lng) })).sort((a, b) => a.km - b.km)[0];
      if (near) $('bkField').value = near.id;
      renderFields();
    } catch (e) {
      $('geoStatus').textContent = e.message;
    }
  }

  /* ---------- booking bar & summary ---------- */
  function fillHours(sel) {
    let h = '';
    for (let i = OPEN; i < CLOSE; i++) h += '<option value="' + i + '">' + hh(i) + '</option>';
    sel.innerHTML = h;
  }
  function initBar() {
    fillHours($('bkStart'));
    fillHours($('eStart'));
    const now = new Date(), d = new Date();
    if (now.getHours() >= 18) d.setDate(d.getDate() + 1);
    $('bkDate').min = iso(now);
    $('bkDate').value = iso(d);
    $('bkStart').value = 18;
  }
  function clampDur(startEl, durEl) {
    const max = CLOSE - (+startEl.value);
    Array.from(durEl.options).forEach((o) => { o.disabled = +o.value > max; });
    if (+durEl.value > max) durEl.value = max;
  }
  function updateSummary() {
    clampDur($('bkStart'), $('bkDur'));
    const f = S.fields.find((x) => String(x.id) === String($('bkField').value));
    const start = +$('bkStart').value, dur = +$('bkDur').value;
    $('sumField').textContent = f ? 'Field ' + f.code : '-';
    $('sumDate').textContent = $('bkDate').value ? dmy($('bkDate').value) : '-';
    $('sumTime').textContent = hh(start) + ' - ' + hh(start + dur);
    $('sumTotal').textContent = f ? rp(f.price * dur) : 'Rp 0';
    document.querySelectorAll('.fcard').forEach((c) => c.classList.toggle('sel', c.dataset.fcard === String($('bkField').value)));
  }

  async function checkSlot() {
    const date = $('bkDate').value;
    if (!date) { toast('Pilih tanggal terlebih dahulu.', true); return; }
    const r = await api('availability', { q: 'start=' + date });
    if (!r.ok) { toast(r.error, true); return; }
    const fid = $('bkField').value, s = +$('bkStart').value, e = s + (+$('bkDur').value);
    const clash = ((r.booked[fid] || {})[date] || []).some((b) => b[0] < e && b[1] > s);
    if (clash) { toast('Slot sudah dipesan. Pilih jam atau lapangan lain.', true); return; }
    toast('Slot tersedia! Pilih metode pembayaran lalu tekan Confirm Reservation.');
    $('summaryBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function confirmBooking() {
    if (!S.user) { toast('Silakan login terlebih dahulu.', true); setTimeout(() => { location.href = 'login.html'; }, 900); return; }
    $('confirmBtn').disabled = true;
    const r = await api('booking_create', { body: {
      field_id: +$('bkField').value, date: $('bkDate').value,
      start: +$('bkStart').value, duration: +$('bkDur').value, method: S.method
    } });
    $('confirmBtn').disabled = false;
    if (!r.ok) { toast(r.error, true); return; }
    toast('Reservasi berhasil dibuat! Total ' + rp(r.total) + '. Selesaikan pembayaran di My Reservations.');
    await refreshAll();
    $('reservations').scrollIntoView({ behavior: 'smooth' });
  }

  /* ---------- recent + calendar ---------- */
  async function loadRecent() {
    const r = await api('recent');
    if (!r.ok) return;
    $('recentBody').innerHTML = r.recent.length ? r.recent.map((b) =>
      '<tr><td><b>' + esc(b.name) + '</b><br /><span class="muted">Field ' + esc(b.code) + '</span></td>' +
      '<td>' + dmy(b.booking_date).slice(0, 5) + '<br />' + hh(+b.start_hour) + '-' + hh(+b.start_hour + +b.duration) + '</td>' +
      '<td><span class="badge ' + (b.payment_status === 'paid' ? 'green' : 'orange') + '">' + (b.payment_status === 'paid' ? 'Paid' : 'Unpaid') + '</span></td></tr>'
    ).join('') : '<tr><td colspan="3" class="muted">Belum ada reservasi.</td></tr>';
  }

  function startWeek() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    const w = d.getDay();
    if (w === 0) d.setDate(d.getDate() + 1);
    else if (w === 6) d.setDate(d.getDate() + 2);
    else d.setDate(d.getDate() - (w - 1));
    return d;
  }
  async function loadAvail() {
    const r = await api('availability', { q: 'start=' + iso(S.week) });
    if (r.ok) { S.avail = r; renderCal(); }
  }
  function renderCal() {
    const A = S.avail;
    if (!A || !S.fields.length) return;
    $('calTitle').textContent = 'Minggu ' + dmy(A.days[0]) + ' - ' + dmy(A.days[4]);
    $('calPrev').disabled = iso(S.week) <= iso(startWeek());
    $('calHead').innerHTML = '<tr><th>FIELD</th>' + A.days.map((d, i) => '<th>' + DAYS[i] + '<small>' + d.slice(8) + '/' + d.slice(5, 7) + '</small></th>').join('') + '</tr>';
    const today = iso(new Date());
    $('calBody').innerHTML = S.fields.map((f) => '<tr><th>FIELD ' + esc(f.code) + '</th>' + A.days.map((d) => {
      if (d < today) return '<td><div class="cell past">-</div></td>';
      const b = ((A.booked[f.id] || {})[d] || []).slice().sort((x, y) => x[0] - y[0]);
      const free = (A.close - A.open) - b.reduce((s, r) => s + r[1] - r[0], 0);
      let h = free <= 0 ? '<div class="cell full">FULL</div>'
        : '<div class="cell free">' + (b.length ? free + ' jam kosong' : pad(A.open) + ' - ' + pad(A.close)) + '<small>FIELD ' + esc(f.code) + '</small></div>';
      b.forEach((r) => { h += '<div class="tag red">' + pad(r[0]) + '-' + pad(r[1]) + '</div>'; });
      return '<td data-pick="1" data-field="' + f.id + '" data-date="' + d + '">' + h + '</td>';
    }).join('') + '</tr>').join('');
  }

  /* ---------- my reservations ---------- */
  const stBadge = (s) => '<span class="badge ' + ({ pending: 'orange', confirmed: 'green', cancelled: 'red' }[s]) + '">' + s + '</span>';
  const payBadge = (s) => '<span class="badge ' + (s === 'paid' ? 'green' : 'orange') + '">' + s + '</span>';

  async function loadMine() {
    if (!S.user) return;
    const r = await api('booking_list');
    if (!r.ok) return;
    S.mine = r.bookings;
    $('resBody').innerHTML = r.bookings.length ? r.bookings.map((b) => {
      let a = '';
      if (b.status === 'pending') {
        a += '<button type="button" class="btn btn-blue btn-sm" data-act="edit" data-id="' + b.id + '">Edit</button>';
        if (b.payment_status === 'unpaid') a += '<button type="button" class="btn btn-orange btn-sm" data-act="pay" data-id="' + b.id + '">Bayar</button>';
      }
      if (b.status !== 'cancelled') a += '<button type="button" class="btn btn-ghost btn-sm" data-act="cancel" data-id="' + b.id + '">Batal</button>';
      else a += '<button type="button" class="btn btn-red btn-sm" data-act="delete" data-id="' + b.id + '">Hapus</button>';
      return '<tr><td>#' + b.id + '</td><td>Field ' + esc(b.field_code) + '<br /><span class="muted">' + esc(b.field_name) + '</span></td>' +
        '<td>' + dmy(b.booking_date) + '</td><td>' + hh(+b.start_hour) + '-' + hh(+b.start_hour + +b.duration) + '</td>' +
        '<td>' + rp(b.total) + '</td><td>' + esc(PAY[b.payment_method]) + '</td><td>' + payBadge(b.payment_status) + '</td><td>' + stBadge(b.status) + '</td>' +
        '<td><div class="acts">' + a + '</div></td></tr>';
    }).join('') : '<tr><td colspan="9" class="muted">Belum ada reservasi. Pilih lapangan &amp; jam di atas.</td></tr>';
  }

  function openEdit(id) {
    const b = S.mine.find((x) => +x.id === +id);
    if (!b) return;
    S.editId = b.id;
    $('eId').textContent = b.id;
    $('eDate').min = iso(new Date());
    $('eDate').value = b.booking_date;
    $('eField').value = b.field_id;
    $('eStart').value = b.start_hour;
    $('eDur').value = b.duration;
    $('eMethod').value = b.payment_method;
    show($('editPanel'), true);
    $('editPanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  async function saveEdit() {
    const r = await api('booking_update', { body: {
      id: S.editId, field_id: +$('eField').value, date: $('eDate').value,
      start: +$('eStart').value, duration: +$('eDur').value, method: $('eMethod').value
    } });
    if (!r.ok) { toast(r.error, true); return; }
    toast('Reservasi berhasil diperbarui.');
    show($('editPanel'), false);
    refreshAll();
  }

  /* ---------- profile ---------- */
  async function saveProfile(e) {
    e.preventDefault();
    const r = await api('profile_update', { body: {
      name: $('pName').value, phone: $('pPhone').value, address: $('pAddress').value,
      lat: $('pLat').value, lng: $('pLng').value,
      current_password: $('pCur').value, new_password: $('pNew').value
    } });
    if (!r.ok) { toast(r.error, true); return; }
    S.user = r.user;
    $('pCur').value = ''; $('pNew').value = '';
    toast('Profil berhasil diperbarui.');
    renderFields();
  }
  async function profileGeo() {
    $('pGeoMsg').textContent = 'Mencari lokasi...';
    try {
      const p = await getPosition();
      $('pLat').value = p.lat.toFixed(7);
      $('pLng').value = p.lng.toFixed(7);
      $('pGeoMsg').textContent = 'Lokasi terisi. Klik "Simpan Profil".';
    } catch (e) { $('pGeoMsg').textContent = e.message; }
  }

  /* ---------- admin ---------- */
  async function loadAdmin() {
    if (!S.user || S.user.role !== 'admin') return;
    const [b, f, u] = await Promise.all([api('booking_list', { q: 'all=1' }), api('fields', { q: 'all=1' }), api('admin_users')]);
    if (b.ok) {
      $('aBookBody').innerHTML = b.bookings.map((x) =>
        '<tr><td>#' + x.id + '</td><td>' + esc(x.user_name) + '<br /><span class="muted">' + esc(x.user_email) + '</span></td>' +
        '<td>Field ' + esc(x.field_code) + '</td><td>' + dmy(x.booking_date) + '</td><td>' + hh(+x.start_hour) + '-' + hh(+x.start_hour + +x.duration) + '</td>' +
        '<td>' + rp(x.total) + '</td>' +
        '<td><select data-act="a-pay" data-id="' + x.id + '"><option value="unpaid"' + (x.payment_status === 'unpaid' ? ' selected="selected"' : '') + '>unpaid</option><option value="paid"' + (x.payment_status === 'paid' ? ' selected="selected"' : '') + '>paid</option></select></td>' +
        '<td><select data-act="a-status" data-id="' + x.id + '">' + ['pending', 'confirmed', 'cancelled'].map((s) => '<option value="' + s + '"' + (x.status === s ? ' selected="selected"' : '') + '>' + s + '</option>').join('') + '</select></td>' +
        '<td><button type="button" class="btn btn-red btn-sm" data-act="a-del" data-id="' + x.id + '">Hapus</button></td></tr>'
      ).join('') || '<tr><td colspan="9" class="muted">Belum ada reservasi.</td></tr>';
      S.adminBookings = b.bookings;
    }
    if (f.ok) {
      S.adminFields = f.fields;
      $('aFieldBody').innerHTML = f.fields.map((x) =>
        '<tr><td><b>' + esc(x.code) + '</b></td><td>' + esc(x.name) + '</td><td>' + esc(x.type) + '</td><td>' + esc(x.location) + '</td><td>' + rp(x.price) + '</td>' +
        '<td>' + (+x.active ? '<span class="badge green">Aktif</span>' : '<span class="badge red">Nonaktif</span>') + '</td>' +
        '<td><div class="acts"><button type="button" class="btn btn-blue btn-sm" data-act="f-edit" data-id="' + x.id + '">Edit</button><button type="button" class="btn btn-red btn-sm" data-act="f-del" data-id="' + x.id + '">Hapus</button></div></td></tr>'
      ).join('');
    }
    if (u.ok) {
      $('aUserBody').innerHTML = u.users.map((x) =>
        '<tr><td>' + x.id + '</td><td>' + esc(x.name) + '</td><td>' + esc(x.email) + '</td><td>' + esc(x.phone || '-') + '</td>' +
        '<td><span class="badge ' + (x.role === 'admin' ? 'blue' : 'green') + '">' + x.role + '</span></td><td>' + x.total_bookings + '</td>' +
        '<td>' + (x.role === 'admin' ? '' : '<button type="button" class="btn btn-red btn-sm" data-act="u-del" data-id="' + x.id + '">Hapus</button>') + '</td></tr>'
      ).join('');
    }
  }
  function resetFieldForm() {
    ['aId', 'aCode', 'aName', 'aLoc', 'aPrice', 'aCap', 'aLat', 'aLng'].forEach((i) => { $(i).value = ''; });
    $('aType').value = 'Indoor Pro';
    $('aActive').value = '1';
    $('aFormTitle').textContent = 'Tambah Lapangan';
  }
  async function saveField(e) {
    e.preventDefault();
    const r = await api('field_save', { body: {
      id: +$('aId').value || 0, code: $('aCode').value, name: $('aName').value, type: $('aType').value,
      location: $('aLoc').value, price: $('aPrice').value, capacity: $('aCap').value,
      lat: $('aLat').value, lng: $('aLng').value, active: $('aActive').value === '1'
    } });
    if (!r.ok) { toast(r.error, true); return; }
    toast('Data lapangan tersimpan.');
    resetFieldForm();
    await loadFields();
    loadAdmin();
  }

  async function refreshAll() {
    await Promise.all([loadMine(), loadAvail(), loadRecent(), loadAdmin()]);
  }

  /* ---------- events ---------- */
  document.addEventListener('click', async (e) => {
    if (e.target.closest('a[href^="http"]')) return;

    const pay = e.target.closest('[data-method]');
    if (pay) {
      S.method = pay.dataset.method;
      document.querySelectorAll('.paytile').forEach((t) => t.classList.toggle('sel', t === pay));
      return;
    }
    const card = e.target.closest('[data-fcard]');
    if (card) { $('bkField').value = card.dataset.fcard; updateSummary(); return; }

    const pick = e.target.closest('td[data-pick]');
    if (pick) {
      $('bkField').value = pick.dataset.field;
      $('bkDate').value = pick.dataset.date;
      updateSummary();
      $('home').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const tab = e.target.closest('[data-tab]');
    if (tab) {
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t === tab));
      show($('tabBookings'), tab.dataset.tab === 'bookings');
      show($('tabFields'), tab.dataset.tab === 'fields');
      show($('tabUsers'), tab.dataset.tab === 'users');
      return;
    }
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT') return;
    const id = +b.dataset.id;
    let r;
    switch (b.dataset.act) {
      case 'edit': openEdit(id); return;
      case 'pay': r = await api('booking_pay', { body: { id } }); if (r.ok) toast('Pembayaran tercatat (simulasi). Menunggu konfirmasi admin.'); break;
      case 'cancel': if (!confirm('Batalkan reservasi ini?')) return; r = await api('booking_cancel', { body: { id } }); if (r.ok) toast('Reservasi dibatalkan.'); break;
      case 'delete':
      case 'a-del': if (!confirm('Hapus reservasi ini secara permanen?')) return; r = await api('booking_delete', { body: { id } }); if (r.ok) toast('Reservasi dihapus.'); break;
      case 'f-edit': {
        const f = (S.adminFields || []).find((x) => +x.id === id);
        if (!f) return;
        $('aId').value = f.id; $('aCode').value = f.code; $('aName').value = f.name; $('aType').value = f.type;
        $('aLoc').value = f.location; $('aPrice').value = f.price; $('aCap').value = f.capacity;
        $('aLat').value = f.lat; $('aLng').value = f.lng; $('aActive').value = String(+f.active);
        $('aFormTitle').textContent = 'Edit Lapangan ' + f.code;
        $('aForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      case 'f-del': if (!confirm('Hapus lapangan ini beserta SEMUA reservasinya?')) return; r = await api('field_delete', { body: { id } }); if (r.ok) { toast('Lapangan dihapus.'); await loadFields(); } break;
      case 'u-del': if (!confirm('Hapus pengguna ini beserta reservasinya?')) return; r = await api('admin_user_delete', { body: { id } }); if (r.ok) toast('Pengguna dihapus.'); break;
      default: return;
    }
    if (r && !r.ok) toast(r.error, true);
    else refreshAll();
  });

  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.tagName !== 'SELECT' || !t.dataset.act) return;
    const id = +t.dataset.id;
    const bk = (S.adminBookings || []).find((x) => +x.id === id);
    if (!bk) return;
    const body = { id, status: bk.status, payment_status: bk.payment_status };
    if (t.dataset.act === 'a-status') body.status = t.value;
    if (t.dataset.act === 'a-pay') body.payment_status = t.value;
    const r = await api('admin_booking_status', { body });
    if (!r.ok) toast(r.error, true); else toast('Status diperbarui.');
    refreshAll();
  });

  ['bkDate', 'bkStart', 'bkDur', 'bkField'].forEach((i) => $(i).addEventListener('change', updateSummary));
  $('eStart').addEventListener('change', () => clampDur($('eStart'), $('eDur')));
  $('bkBtn').addEventListener('click', checkSlot);
  $('confirmBtn').addEventListener('click', confirmBooking);
  $('geoBtn').addEventListener('click', locate);
  $('pGeo').addEventListener('click', profileGeo);
  $('eSave').addEventListener('click', saveEdit);
  $('eClose').addEventListener('click', () => show($('editPanel'), false));
  $('profileForm').addEventListener('submit', saveProfile);
  $('aForm').addEventListener('submit', saveField);
  $('aReset').addEventListener('click', resetFieldForm);
  $('calPrev').addEventListener('click', () => { S.week.setDate(S.week.getDate() - 7); loadAvail(); });
  $('calNext').addEventListener('click', () => { S.week.setDate(S.week.getDate() + 7); loadAvail(); });
  $('navLogout').addEventListener('click', async (e) => {
    e.preventDefault();
    await api('logout', { body: {} });
    location.href = 'index.html';
  });

  /* ---------- init ---------- */
  (async function init() {
    initBar();
    S.week = startWeek();
    await loadMe();
    await loadFields();
    await Promise.all([loadRecent(), loadAvail(), loadMine(), loadAdmin()]);
    if (location.hash === '#admin' && $('admin')) $('admin').scrollIntoView();
  })();
})();
