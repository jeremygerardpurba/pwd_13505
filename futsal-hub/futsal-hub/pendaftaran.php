<?php
/** FUTSAL HUB - Proses registrasi pengguna baru (password dienkripsi bcrypt) */
declare(strict_types=1);
require_once __DIR__ . '/index.php';

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        header('Location: pendaftaran.html');
        exit;
    }
    $in    = body();
    $name  = trim((string)($in['name'] ?? ''));
    $email = strtolower(trim((string)($in['email'] ?? '')));
    $phone = trim((string)($in['phone'] ?? ''));
    $pass  = (string)($in['password'] ?? '');
    $conf  = (string)($in['confirm'] ?? '');

    if (mb_strlen($name) < 3 || mb_strlen($name) > 100) {
        fail('Nama lengkap minimal 3 karakter.');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150) {
        fail('Format email tidak valid.');
    }
    if ($phone !== '' && !preg_match('/^[0-9+\-\s]{8,20}$/', $phone)) {
        fail('Nomor telepon tidak valid.');
    }
    if (!pw_ok($pass)) {
        fail('Password minimal 8 karakter, kombinasi huruf & angka.');
    }
    if ($pass !== $conf) {
        fail('Konfirmasi password tidak sama.');
    }
    $st = db()->prepare('SELECT 1 FROM users WHERE email=?');
    $st->execute([$email]);
    if ($st->fetchColumn()) {
        fail('Email sudah terdaftar.', 409);
    }
    // Enkripsi password (bcrypt, salt otomatis)
    $hash = password_hash($pass, PASSWORD_BCRYPT);
    db()->prepare("INSERT INTO users (name,email,password_hash,phone,role) VALUES (?,?,?,?,'user')")
        ->execute([$name, $email, $hash, $phone ?: null]);
    json_out(['ok' => true, 'redirect' => 'login.html?registered=1']);
} catch (PDOException $e) {
    fail('Database error. Pastikan MySQL aktif. (' . $e->getMessage() . ')', 500);
}
