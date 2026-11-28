<?php
/** FUTSAL HUB - Proses login (user & admin). Dipanggil via fetch dari login.html */
declare(strict_types=1);
require_once __DIR__ . '/index.php';

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        header('Location: login.html');
        exit;
    }
    // Pembatasan percobaan login (anti brute-force sederhana)
    if (($_SESSION['login_lock'] ?? 0) > time()) {
        fail('Terlalu banyak percobaan. Coba lagi dalam ' . ($_SESSION['login_lock'] - time()) . ' detik.', 429);
    }
    $in = body();
    $email = strtolower(trim((string)($in['email'] ?? '')));
    $pass  = (string)($in['password'] ?? '');
    if ($email === '' || $pass === '') {
        fail('Email dan password wajib diisi.');
    }
    $st = db()->prepare('SELECT id,password_hash,role,name FROM users WHERE email=?');
    $st->execute([$email]);
    $u = $st->fetch();
    if (!$u || !password_verify($pass, $u['password_hash'])) {
        $_SESSION['login_fail'] = ($_SESSION['login_fail'] ?? 0) + 1;
        if ($_SESSION['login_fail'] >= 5) {
            $_SESSION['login_lock'] = time() + 60;
            $_SESSION['login_fail'] = 0;
        }
        fail('Email atau password salah.', 401);
    }
    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$u['id'];
    $_SESSION['login_fail'] = 0;
    $_SESSION['csrf'] = bin2hex(random_bytes(16));
    json_out(['ok' => true, 'role' => $u['role'], 'redirect' => $u['role'] === 'admin' ? 'index.html#admin' : 'index.html']);
} catch (PDOException $e) {
    fail('Database error. Pastikan MySQL aktif. (' . $e->getMessage() . ')', 500);
}
