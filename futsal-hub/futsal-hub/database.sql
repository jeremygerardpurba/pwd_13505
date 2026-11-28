-- Akun admin (admin@futsalhub.id / Admin#2026) dibuat otomatis oleh PHP saat halaman pertama dibuka.
CREATE DATABASE IF NOT EXISTS `futsal_hub` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `futsal_hub`;

CREATE TABLE IF NOT EXISTS users (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS fields (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bookings (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO fields (code,name,type,location,price,capacity,lat,lng,image) VALUES
('A','Arena Condongcatur','Indoor Pro','Jl. Affandi, Condongcatur, Sleman',150000,300,-7.7600000,110.4000000,'field-indoor.svg'),
('B','Rooftop Malioboro','Rooftop Spots','Jl. Pajeksan, Gondomanan, Yogyakarta',180000,200,-7.7926000,110.3665000,'field-rooftop.svg'),
('C','Kaliurang Futsal Center','Indoor Pro','Jl. Kaliurang Km 5, Sleman',140000,300,-7.7570000,110.3790000,'field-indoor.svg'),
('D','Bantul Sport Park','Outdoor Spots','Jl. Jenderal Sudirman, Bantul',100000,150,-7.8870000,110.3300000,'field-outdoor.svg'),
('E','Kotagede Sky Court','Rooftop Spots','Jl. Kemasan, Kotagede, Yogyakarta',130000,200,-7.8290000,110.3980000,'field-rooftop.svg');