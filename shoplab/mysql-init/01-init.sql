CREATE DATABASE IF NOT EXISTS shoplab;
USE shoplab;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('user','admin') DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login TIMESTAMP NULL,
  reset_token VARCHAR(100) NULL
);

CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  price DECIMAL(10,2) NOT NULL,
  stock INT DEFAULT 0,
  category VARCHAR(100),
  image VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  total DECIMAL(10,2),
  status ENUM('pending','paid','shipped','cancelled') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT,
  product_id INT,
  quantity INT,
  price DECIMAL(10,2),
  FOREIGN KEY (order_id) REFERENCES orders(id),
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT,
  user_id INT,
  username VARCHAR(50),
  content TEXT,
  rating INT DEFAULT 5,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS newsletter (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(100) NOT NULL,
  subscribed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Mots de passe en clair (broken auth)
INSERT INTO users (username, email, password, role) VALUES
  ('admin', 'admin@shoplab.local', 'admin123', 'admin'),
  ('alice', 'alice@example.com', 'password1', 'user'),
  ('bob', 'bob@example.com', '123456', 'user'),
  ('charlie', 'charlie@example.com', 'charlie2024', 'user');

INSERT INTO products (name, description, price, stock, category, image) VALUES
  ('Laptop UltraPro X1', 'Laptop haute performance 16Go RAM, SSD 512Go. Idéal pour les professionnels exigeants.', 1299.99, 15, 'Informatique', '/img/laptop.jpg'),
  ('Smartphone Nova 12', 'Écran AMOLED 6.7", 256Go de stockage, batterie 5000mAh.', 699.99, 42, 'Téléphonie', '/img/phone.jpg'),
  ('Casque Audio ZenSound', 'Réduction de bruit active, autonomie 30h, son cristallin.', 189.99, 28, 'Audio', '/img/headphones.jpg'),
  ('Montre Connectée FitTrack', 'Suivi santé complet, GPS intégré, résistant à l''eau 50m.', 249.99, 33, 'Wearable', '/img/watch.jpg'),
  ('Clavier Mécanique TypeForce', 'Switches Cherry MX Red, rétroéclairage RGB, format TKL.', 129.99, 60, 'Périphériques', '/img/keyboard.jpg'),
  ('Écran 4K ProDisplay 27"', 'Dalle IPS, 144Hz, HDR400, compatible USB-C.', 449.99, 20, 'Écrans', '/img/monitor.jpg'),
  ('Souris Gaming SpeedX', 'Capteur optique 25600 DPI, 8 boutons programmables.', 79.99, 75, 'Périphériques', '/img/mouse.jpg'),
  ('SSD NVMe 1To UltraSpeed', 'Lecture 7000MB/s, écriture 6500MB/s, format M.2.', 109.99, 50, 'Stockage', '/img/ssd.jpg'),
  ('Webcam 4K StreamPro', 'Autofocus IA, micro stéréo intégré, grand angle 90°.', 159.99, 18, 'Accessoires', '/img/webcam.jpg'),
  ('Hub USB-C 10 ports', 'HDMI 4K, SD/microSD, Ethernet Gigabit, charge 100W.', 59.99, 90, 'Accessoires', '/img/hub.jpg');

INSERT INTO reviews (product_id, user_id, username, content, rating) VALUES
  (1, 2, 'alice', 'Excellent produit, très rapide et silencieux !', 5),
  (1, 3, 'bob', 'Bon rapport qualité/prix, livraison rapide.', 4),
  (2, 2, 'alice', 'Super smartphone, photos magnifiques.', 5),
  (3, 4, 'charlie', 'Son incroyable, confort parfait.', 5),
  (5, 3, 'bob', 'Clavier top, les switches sont agréables.', 4);
