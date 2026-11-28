/* FUTSAL HUB - JS untuk login.html & pendaftaran.html */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  function show(msg, ok) {
    var m = $('authMsg');
    m.textContent = msg;
    m.className = 'msg ' + (ok ? 'ok' : 'err');
  }

  function post(url, data) {
    return fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }).then(function (r) { return r.json(); })
      .catch(function () {
        return { ok: false, error: 'Tidak dapat terhubung ke server. Buka lewat http://localhost/... (Apache & MySQL harus aktif).' };
      });
  }

  // Jika sudah login, langsung ke beranda
  fetch('index.php?action=me', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (j) { if (j.ok && j.user) { location.href = 'index.html'; } })
    .catch(function () {});

  if (/registered=1/.test(location.search) && $('authMsg')) {
    show('Registrasi berhasil! Silakan login.', true);
  }

  var lf = $('loginForm');
  if (lf) {
    lf.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = $('email').value.trim();
      var pass = $('password').value;
      if (!email || !pass) { show('Email dan password wajib diisi.'); return; }
      $('loginBtn').disabled = true;
      post('login.php', { email: email, password: pass }).then(function (j) {
        $('loginBtn').disabled = false;
        if (!j.ok) { show(j.error || 'Login gagal.'); return; }
        location.href = j.redirect || 'index.html';
      });
    });
  }

  var rf = $('regForm');
  if (rf) {
    $('password').addEventListener('input', function () {
      var p = this.value, s = 0;
      if (p.length >= 8) s++;
      if (/[A-Za-z]/.test(p) && /\d/.test(p)) s++;
      if (/[^A-Za-z0-9]/.test(p) || p.length >= 12) s++;
      var bar = $('strengthBar');
      bar.style.width = (s * 33.4) + '%';
      bar.style.background = ['#d92d2d', '#f26a1b', '#e0b500', '#2d9a3f'][s];
    });
    rf.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = {
        name: $('name').value.trim(),
        email: $('email').value.trim(),
        phone: $('phone').value.trim(),
        password: $('password').value,
        confirm: $('confirm').value
      };
      if (d.name.length < 3) { show('Nama lengkap minimal 3 karakter.'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) { show('Format email tidak valid.'); return; }
      if (d.password.length < 8 || !/[A-Za-z]/.test(d.password) || !/\d/.test(d.password)) {
        show('Password minimal 8 karakter, kombinasi huruf & angka.'); return;
      }
      if (d.password !== d.confirm) { show('Konfirmasi password tidak sama.'); return; }
      $('regBtn').disabled = true;
      post('pendaftaran.php', d).then(function (j) {
        $('regBtn').disabled = false;
        if (!j.ok) { show(j.error || 'Registrasi gagal.'); return; }
        location.href = j.redirect || 'login.html';
      });
    });
  }
})();
