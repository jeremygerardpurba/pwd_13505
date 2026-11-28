<?php
declare(strict_types=1);
date_default_timezone_set('Asia/Jakarta');

/* ====== KONFIGURASI DATABASE (sesuaikan dengan XAMPP/Laragon) ====== */
const DB_HOST = '127.0.0.1';
const DB_USER = 'root';
const DB_PASS = '';
const DB_NAME = 'futsal_hub';

const OPEN_HOUR  = 8;
const CLOSE_HOUR = 22;
const PAYMENTS   = ['qris', 'gopay', 'ovo', 'bank'];
const TYPES      = ['Indoor Pro', 'Rooftop Spots', 'Outdoor Spots'];

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
    session_start();
}
if (empty($_SESSION['csrf'])) {
    $_SESSION['csrf'] = bin2hex(random_bytes(16));
}

/* ====== DATABASE ====== */
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $opt = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];
    $boot = new PDO('mysql:host=' . DB_HOST . ';charset=utf8mb4', DB_USER, DB_PASS, $opt);
    $boot->exec('CREATE DATABASE IF NOT EXISTS `' . DB_NAME . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    $pdo = new PDO('mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS, $opt);
    install($pdo);
    return $pdo;
}

function install(PDO $pdo): void
{
    $pdo->exec("CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        phone VARCHAR(20) NULL,
        address VARCHAR(255) NULL,
        lat DECIMAL(10,7) NULL,
        lng DECIMAL(10,7) NULL,
        role ENUM('user','admin') NOT NULL DEFAULT 'user',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $pdo->exec("CREATE TABLE IF NOT EXISTS fields (
        id INT AUTO_INCREMENT PRIMARY KEY,
        code VARCHAR(5) NOT NULL,
        name VARCHAR(100) NOT NULL,
        type VARCHAR(30) NOT NULL,
        location VARCHAR(150) NOT NULL,
        price INT NOT NULL,
        capacity INT NOT NULL DEFAULT 0,
        lat DECIMAL(10,7) NOT NULL,
        lng DECIMAL(10,7) NOT NULL,
        image VARCHAR(60) NOT NULL,
        active TINYINT(1) NOT NULL DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $pdo->exec("CREATE TABLE IF NOT EXISTS bookings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        field_id INT NOT NULL,
        booking_date DATE NOT NULL,
        start_hour TINYINT NOT NULL,
        duration TINYINT NOT NULL,
        total INT NOT NULL,
        payment_method VARCHAR(10) NOT NULL,
        payment_status ENUM('unpaid','paid') NOT NULL DEFAULT 'unpaid',
        status ENUM('pending','confirmed','cancelled') NOT NULL DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_slot (field_id, booking_date),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (field_id) REFERENCES fields(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // Seed admin (email khusus admin)
    if ((int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() === 0) {
        $pdo->prepare('INSERT INTO users (name,email,password_hash,phone,role) VALUES (?,?,?,?,?)')
            ->execute(['Administrator', 'admin@futsalhub.id', password_hash('Admin#2026', PASSWORD_BCRYPT), '081234567890', 'admin']);
    }
    // Seed lapangan di Jogja
    if ((int)$pdo->query('SELECT COUNT(*) FROM fields')->fetchColumn() === 0) {
        $seed = [
            ['A', 'Arena Condongcatur',   'Indoor Pro',    'Jl. Affandi, Condongcatur, Sleman',  150000, 300, -7.7600000, 110.4000000, 'field-indoor.svg'],
            ['B', 'Rooftop Malioboro',    'Rooftop Spots', 'Jl. Pajeksan, Gondomanan, Yogyakarta', 180000, 200, -7.7926000, 110.3665000, 'field-rooftop.svg'],
            ['C', 'Kaliurang Futsal Center', 'Indoor Pro', 'Jl. Kaliurang Km 5, Sleman',          140000, 300, -7.7570000, 110.3790000, 'field-indoor.svg'],
            ['D', 'Bantul Sport Park',    'Outdoor Spots', 'Jl. Jenderal Sudirman, Bantul',       100000, 150, -7.8870000, 110.3300000, 'field-outdoor.svg'],
            ['E', 'Kotagede Sky Court',   'Rooftop Spots', 'Jl. Kemasan, Kotagede, Yogyakarta',   130000, 200, -7.8290000, 110.3980000, 'field-rooftop.svg'],
        ];
        $st = $pdo->prepare('INSERT INTO fields (code,name,type,location,price,capacity,lat,lng,image) VALUES (?,?,?,?,?,?,?,?,?)');
        foreach ($seed as $row) {
            $st->execute($row);
        }
    }
}

/* ====== HELPER ====== */
function json_out(array $data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $msg, int $code = 400): void
{
    json_out(['ok' => false, 'error' => $msg], $code);
}
function body(): array
{
    $j = json_decode(file_get_contents('php://input') ?: '', true);
    return is_array($j) ? $j : $_POST;
}
function current_user(): ?array
{
    if (empty($_SESSION['uid'])) {
        return null;
    }
    $st = db()->prepare('SELECT id,name,email,phone,address,lat,lng,role,created_at FROM users WHERE id=?');
    $st->execute([$_SESSION['uid']]);
    return $st->fetch() ?: null;
}
function need_login(): array
{
    $u = current_user();
    if (!$u) {
        fail('Silakan login terlebih dahulu.', 401);
    }
    return $u;
}
function need_admin(): array
{
    $u = need_login();
    if ($u['role'] !== 'admin') {
        fail('Akses khusus admin.', 403);
    }
    return $u;
}
function check_csrf(): void
{
    $t = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!hash_equals($_SESSION['csrf'], (string)$t)) {
        fail('Token keamanan tidak valid. Muat ulang halaman.', 419);
    }
}
function pw_ok(string $p): bool
{
    return strlen($p) >= 8 && preg_match('/[A-Za-z]/', $p) && preg_match('/\d/', $p);
}
function geo_or_null($v, float $max): ?float
{
    if ($v === null || $v === '' || !is_numeric($v)) {
        return null;
    }
    $f = (float)$v;
    return abs($f) <= $max ? $f : null;
}
function booking_input(array $in): array
{
    $date = (string)($in['date'] ?? '');
    $d = DateTime::createFromFormat('Y-m-d', $date);
    if (!$d || $d->format('Y-m-d') !== $date) {
        fail('Tanggal tidak valid.');
    }
    $start = (int)($in['start'] ?? 0);
    $dur   = (int)($in['duration'] ?? 0);
    if ($dur < 1 || $dur > 4) {
        fail('Durasi harus 1-4 jam.');
    }
    if ($start < OPEN_HOUR || $start + $dur > CLOSE_HOUR) {
        fail('Jam operasional 08:00 - 22:00.');
    }
    if ($date < date('Y-m-d')) {
        fail('Tanggal sudah lewat.');
    }
    if ($date === date('Y-m-d') && $start <= (int)date('G')) {
        fail('Jam tersebut sudah lewat.');
    }
    return [$date, $start, $dur];
}
function has_conflict(int $fid, string $date, int $start, int $dur, int $ignore = 0): bool
{
    $st = db()->prepare("SELECT 1 FROM bookings WHERE field_id=? AND booking_date=? AND status<>'cancelled'
                         AND id<>? AND start_hour < ? AND start_hour + duration > ? LIMIT 1");
    $st->execute([$fid, $date, $ignore, $start + $dur, $start]);
    return (bool)$st->fetchColumn();
}
function get_field(int $id): array
{
    $st = db()->prepare('SELECT * FROM fields WHERE id=? AND active=1');
    $st->execute([$id]);
    return $st->fetch() ?: fail('Lapangan tidak ditemukan / nonaktif.', 404);
}
function get_booking(int $id): array
{
    $st = db()->prepare('SELECT * FROM bookings WHERE id=?');
    $st->execute([$id]);
    return $st->fetch() ?: fail('Reservasi tidak ditemukan.', 404);
}
function own_or_admin(array $b, array $u): void
{
    if ($u['role'] !== 'admin' && (int)$b['user_id'] !== (int)$u['id']) {
        fail('Bukan reservasi Anda.', 403);
    }
}

/* ====== ROUTER API ====== */
function route(): void
{
    try {
        $a = $_GET['action'] ?? '';
        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            check_csrf();
        }
        switch ($a) {
            case 'me':
                json_out(['ok' => true, 'user' => current_user(), 'csrf' => $_SESSION['csrf']]);

            case 'logout':
                $_SESSION = [];
                session_destroy();
                json_out(['ok' => true]);

            /* ---------- FIELDS (READ publik) ---------- */
            case 'fields':
                $all = ($_GET['all'] ?? '') === '1';
                if ($all) {
                    need_admin();
                }
                $rows = db()->query('SELECT * FROM fields' . ($all ? '' : ' WHERE active=1') . ' ORDER BY code')->fetchAll();
                json_out(['ok' => true, 'fields' => $rows]);

            case 'availability':
                $start = (string)($_GET['start'] ?? date('Y-m-d'));
                $d = DateTime::createFromFormat('Y-m-d', $start);
                if (!$d || $d->format('Y-m-d') !== $start) {
                    fail('Tanggal tidak valid.');
                }
                $days = [];
                for ($i = 0; $i < 5; $i++) {
                    $days[] = (clone $d)->modify("+$i day")->format('Y-m-d');
                }
                $st = db()->prepare("SELECT field_id,booking_date,start_hour,duration FROM bookings
                                     WHERE booking_date BETWEEN ? AND ? AND status<>'cancelled'");
                $st->execute([$days[0], $days[4]]);
                $booked = [];
                foreach ($st->fetchAll() as $r) {
                    $booked[$r['field_id']][$r['booking_date']][] = [(int)$r['start_hour'], (int)$r['start_hour'] + (int)$r['duration']];
                }
                json_out(['ok' => true, 'days' => $days, 'booked' => (object)$booked, 'open' => OPEN_HOUR, 'close' => CLOSE_HOUR]);

            case 'recent':
                $rows = db()->query("SELECT u.name,f.code,b.booking_date,b.start_hour,b.duration,b.payment_status,b.status
                                     FROM bookings b JOIN users u ON u.id=b.user_id JOIN fields f ON f.id=b.field_id
                                     ORDER BY b.id DESC LIMIT 6")->fetchAll();
                foreach ($rows as &$r) {
                    $p = preg_split('/\s+/', trim($r['name']));
                    $r['name'] = $p[0] . (isset($p[1]) ? ' ' . mb_substr($p[1], 0, 1) . '.' : '');
                }
                json_out(['ok' => true, 'recent' => $rows]);

            /* ---------- CRUD #1: RESERVASI ---------- */
            case 'booking_list':
                $u = need_login();
                $all = $u['role'] === 'admin' && ($_GET['all'] ?? '') === '1';
                $sql = 'SELECT b.*, f.code AS field_code, f.name AS field_name, f.type AS field_type,
                               u.name AS user_name, u.email AS user_email
                        FROM bookings b JOIN fields f ON f.id=b.field_id JOIN users u ON u.id=b.user_id'
                    . ($all ? '' : ' WHERE b.user_id=?') . ' ORDER BY b.booking_date DESC, b.start_hour DESC';
                $st = db()->prepare($sql);
                $st->execute($all ? [] : [$u['id']]);
                json_out(['ok' => true, 'bookings' => $st->fetchAll()]);

            case 'booking_create':
                $u = need_login();
                $in = body();
                $f = get_field((int)($in['field_id'] ?? 0));
                [$date, $start, $dur] = booking_input($in);
                $method = (string)($in['method'] ?? '');
                if (!in_array($method, PAYMENTS, true)) {
                    fail('Metode pembayaran tidak valid.');
                }
                if (has_conflict((int)$f['id'], $date, $start, $dur)) {
                    fail('Slot sudah dipesan orang lain. Pilih jam/lapangan lain.', 409);
                }
                $total = (int)$f['price'] * $dur;
                db()->prepare('INSERT INTO bookings (user_id,field_id,booking_date,start_hour,duration,total,payment_method) VALUES (?,?,?,?,?,?,?)')
                    ->execute([$u['id'], $f['id'], $date, $start, $dur, $total, $method]);
                json_out(['ok' => true, 'id' => (int)db()->lastInsertId(), 'total' => $total]);

            case 'booking_update':
                $u = need_login();
                $in = body();
                $b = get_booking((int)($in['id'] ?? 0));
                own_or_admin($b, $u);
                if ($u['role'] !== 'admin' && $b['status'] !== 'pending') {
                    fail('Hanya reservasi berstatus pending yang dapat diubah.');
                }
                $f = get_field((int)($in['field_id'] ?? 0));
                [$date, $start, $dur] = booking_input($in);
                $method = (string)($in['method'] ?? '');
                if (!in_array($method, PAYMENTS, true)) {
                    fail('Metode pembayaran tidak valid.');
                }
                if (has_conflict((int)$f['id'], $date, $start, $dur, (int)$b['id'])) {
                    fail('Slot sudah dipesan orang lain.', 409);
                }
                db()->prepare('UPDATE bookings SET field_id=?,booking_date=?,start_hour=?,duration=?,total=?,payment_method=? WHERE id=?')
                    ->execute([$f['id'], $date, $start, $dur, (int)$f['price'] * $dur, $method, $b['id']]);
                json_out(['ok' => true]);

            case 'booking_pay':
                $u = need_login();
                $b = get_booking((int)(body()['id'] ?? 0));
                own_or_admin($b, $u);
                if ($b['status'] === 'cancelled') {
                    fail('Reservasi sudah dibatalkan.');
                }
                db()->prepare("UPDATE bookings SET payment_status='paid' WHERE id=?")->execute([$b['id']]);
                json_out(['ok' => true]);

            case 'booking_cancel':
                $u = need_login();
                $b = get_booking((int)(body()['id'] ?? 0));
                own_or_admin($b, $u);
                db()->prepare("UPDATE bookings SET status='cancelled' WHERE id=?")->execute([$b['id']]);
                json_out(['ok' => true]);

            case 'booking_delete':
                $u = need_login();
                $b = get_booking((int)(body()['id'] ?? 0));
                own_or_admin($b, $u);
                if ($u['role'] !== 'admin' && $b['status'] !== 'cancelled') {
                    fail('Batalkan reservasi terlebih dahulu sebelum menghapus.');
                }
                db()->prepare('DELETE FROM bookings WHERE id=?')->execute([$b['id']]);
                json_out(['ok' => true]);

            /* ---------- PROFIL ---------- */
            case 'profile_update':
                $u = need_login();
                $in = body();
                $name  = trim((string)($in['name'] ?? ''));
                $phone = trim((string)($in['phone'] ?? ''));
                $addr  = trim((string)($in['address'] ?? ''));
                if (mb_strlen($name) < 3 || mb_strlen($name) > 100) {
                    fail('Nama minimal 3 karakter.');
                }
                if ($phone !== '' && !preg_match('/^[0-9+\-\s]{8,20}$/', $phone)) {
                    fail('Nomor telepon tidak valid.');
                }
                $lat = geo_or_null($in['lat'] ?? null, 90);
                $lng = geo_or_null($in['lng'] ?? null, 180);
                $newp = (string)($in['new_password'] ?? '');
                if ($newp !== '') {
                    $st = db()->prepare('SELECT password_hash FROM users WHERE id=?');
                    $st->execute([$u['id']]);
                    if (!password_verify((string)($in['current_password'] ?? ''), (string)$st->fetchColumn())) {
                        fail('Password saat ini salah.');
                    }
                    if (!pw_ok($newp)) {
                        fail('Password baru minimal 8 karakter, kombinasi huruf & angka.');
                    }
                    db()->prepare('UPDATE users SET password_hash=? WHERE id=?')
                        ->execute([password_hash($newp, PASSWORD_BCRYPT), $u['id']]);
                }
                db()->prepare('UPDATE users SET name=?,phone=?,address=?,lat=?,lng=? WHERE id=?')
                    ->execute([$name, $phone ?: null, $addr ?: null, $lat, $lng, $u['id']]);
                json_out(['ok' => true, 'user' => current_user()]);

            /* ---------- ADMIN ---------- */
            case 'admin_booking_status':
                need_admin();
                $in = body();
                $b = get_booking((int)($in['id'] ?? 0));
                $status = (string)($in['status'] ?? $b['status']);
                $pay    = (string)($in['payment_status'] ?? $b['payment_status']);
                if (!in_array($status, ['pending', 'confirmed', 'cancelled'], true) || !in_array($pay, ['unpaid', 'paid'], true)) {
                    fail('Status tidak valid.');
                }
                db()->prepare('UPDATE bookings SET status=?,payment_status=? WHERE id=?')->execute([$status, $pay, $b['id']]);
                json_out(['ok' => true]);

            case 'admin_users':
                need_admin();
                $rows = db()->query("SELECT u.id,u.name,u.email,u.phone,u.role,u.created_at,
                                     (SELECT COUNT(*) FROM bookings b WHERE b.user_id=u.id) AS total_bookings
                                     FROM users u ORDER BY u.id")->fetchAll();
                json_out(['ok' => true, 'users' => $rows]);

            case 'admin_user_delete':
                $adm = need_admin();
                $id = (int)(body()['id'] ?? 0);
                if ($id === (int)$adm['id']) {
                    fail('Tidak bisa menghapus akun sendiri.');
                }
                $st = db()->prepare("DELETE FROM users WHERE id=? AND role='user'");
                $st->execute([$id]);
                json_out(['ok' => true]);

            /* ---------- CRUD #2: LAPANGAN (admin) ---------- */
            case 'field_save':
                need_admin();
                $in = body();
                $id    = (int)($in['id'] ?? 0);
                $code  = strtoupper(trim((string)($in['code'] ?? '')));
                $name  = trim((string)($in['name'] ?? ''));
                $type  = (string)($in['type'] ?? '');
                $loc   = trim((string)($in['location'] ?? ''));
                $price = (int)($in['price'] ?? 0);
                $cap   = max(0, (int)($in['capacity'] ?? 0));
                $lat   = geo_or_null($in['lat'] ?? null, 90);
                $lng   = geo_or_null($in['lng'] ?? null, 180);
                $act   = !empty($in['active']) ? 1 : 0;
                if (!preg_match('/^[A-Z0-9]{1,5}$/', $code)) {
                    fail('Kode lapangan 1-5 huruf/angka.');
                }
                if ($name === '' || mb_strlen($name) > 100 || $loc === '') {
                    fail('Nama & lokasi lapangan wajib diisi.');
                }
                if (!in_array($type, TYPES, true)) {
                    fail('Tipe lapangan tidak valid.');
                }
                if ($price < 10000 || $price > 2000000) {
                    fail('Harga per jam harus 10.000 - 2.000.000.');
                }
                if ($lat === null || $lng === null) {
                    fail('Koordinat latitude/longitude wajib valid.');
                }
                $img = ['Indoor Pro' => 'field-indoor.svg', 'Rooftop Spots' => 'field-rooftop.svg', 'Outdoor Spots' => 'field-outdoor.svg'][$type];
                if ($id > 0) {
                    db()->prepare('UPDATE fields SET code=?,name=?,type=?,location=?,price=?,capacity=?,lat=?,lng=?,image=?,active=? WHERE id=?')
                        ->execute([$code, $name, $type, $loc, $price, $cap, $lat, $lng, $img, $act, $id]);
                } else {
                    db()->prepare('INSERT INTO fields (code,name,type,location,price,capacity,lat,lng,image,active) VALUES (?,?,?,?,?,?,?,?,?,?)')
                        ->execute([$code, $name, $type, $loc, $price, $cap, $lat, $lng, $img, $act]);
                }
                json_out(['ok' => true]);

            case 'field_delete':
                need_admin();
                db()->prepare('DELETE FROM fields WHERE id=?')->execute([(int)(body()['id'] ?? 0)]);
                json_out(['ok' => true]);

            default:
                fail('Aksi tidak dikenal.', 404);
        }
    } catch (PDOException $e) {
        fail('Database error. Pastikan MySQL aktif & konfigurasi di index.php benar. (' . $e->getMessage() . ')', 500);
    }
}

/* Jalankan router hanya jika file ini diakses langsung */
if (realpath(__FILE__) === realpath($_SERVER['SCRIPT_FILENAME'] ?? '')) {
    if (!isset($_GET['action'])) {
        header('Location: index.html');
        exit;
    }
    route();
}
