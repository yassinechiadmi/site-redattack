const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');

// ── VULN Upload : pas de validation du type de fichier ──
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../public/uploads')),
  filename: (req, file, cb) => cb(null, file.originalname) // Nom d'origine conservé → path traversal
});
const upload = multer({ storage });

// ── VULN Auth admin : vérification du rôle côté session seulement, pas de vrai middleware ──
function requireAdmin(req, res, next) {
  const user = req.session.user;
  // Bypass possible via manipulation de session ou cookie
  if (user && user.role === 'admin') return next();

  // ── VULN : Header X-Admin-Override accepté comme bypass ──
  if (req.headers['x-admin-override'] === process.env.ADMIN_TOKEN) return next();

  res.status(403).render('admin/forbidden', { user: req.session.user || null, cart: [] });
}

router.get('/', requireAdmin, async (req, res) => {
  const [[{ userCount }]] = await global.db.query('SELECT COUNT(*) as userCount FROM users');
  const [[{ productCount }]] = await global.db.query('SELECT COUNT(*) as productCount FROM products');
  const [[{ orderCount }]] = await global.db.query('SELECT COUNT(*) as orderCount FROM orders');
  const [[{ revenue }]] = await global.db.query('SELECT COALESCE(SUM(total),0) as revenue FROM orders WHERE status != "cancelled"');
  const [recentOrders] = await global.db.query('SELECT o.*, u.username FROM orders o JOIN users u ON o.user_id = u.id ORDER BY o.created_at DESC LIMIT 5');

  res.render('admin/dashboard', { user: req.session.user, userCount, productCount, orderCount, revenue, recentOrders, cart: [] });
});

router.get('/users', requireAdmin, async (req, res) => {
  const [users] = await global.db.query('SELECT * FROM users ORDER BY id');
  res.render('admin/users', { user: req.session.user, users, cart: [] });
});

// ── VULN Mass assignment : tous les champs du body sont appliqués ──
router.post('/users/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { username, email, password, role } = req.body;
  await global.db.query(
    'UPDATE users SET username=?, email=?, password=?, role=? WHERE id=?',
    [username, email, password, role, id]
  );
  res.redirect('/admin/users?message=Utilisateur+mis+à+jour');
});

router.get('/products', requireAdmin, async (req, res) => {
  const [products] = await global.db.query('SELECT * FROM products ORDER BY id');
  res.render('admin/products', { user: req.session.user, products, cart: [], message: req.query.message || null });
});

router.post('/products/add', requireAdmin, upload.single('image'), async (req, res) => {
  const { name, description, price, stock, category } = req.body;
  const image = req.file ? `/uploads/${req.file.filename}` : '/img/default.jpg';

  await global.db.query(
    'INSERT INTO products (name, description, price, stock, category, image) VALUES (?, ?, ?, ?, ?, ?)',
    [name, description, price, stock, category, image]
  );
  res.redirect('/admin/products?message=Produit+ajouté');
});

// ── VULN : Upload sans validation d'extension → permet upload de .js, .php, etc. ──
router.post('/upload', requireAdmin, upload.single('file'), (req, res) => {
  if (!req.file) return res.json({ error: 'Aucun fichier' });
  res.json({
    success: true,
    filename: req.file.filename,
    path: `/uploads/${req.file.filename}`,
    size: req.file.size
  });
});

router.get('/orders', requireAdmin, async (req, res) => {
  const [orders] = await global.db.query('SELECT o.*, u.username, u.email FROM orders o JOIN users u ON o.user_id = u.id ORDER BY o.created_at DESC');
  res.render('admin/orders', { user: req.session.user, orders, cart: [] });
});

// ── VULN : Exécution de requête SQL arbitraire via panel admin ──
router.get('/upload-form', requireAdmin, (req, res) => {
  res.render('admin/upload-form', { user: req.session.user, cart: [] });
});

router.get('/sql', requireAdmin, (req, res) => {
  res.render('admin/sql', { user: req.session.user, result: null, error: null, cart: [], query: '' });
});

router.post('/sql', requireAdmin, async (req, res) => {
  const { query } = req.body;
  try {
    const [result] = await global.db.query(query);
    res.render('admin/sql', { user: req.session.user, result, error: null, cart: [], query });
  } catch (e) {
    res.render('admin/sql', { user: req.session.user, result: null, error: e.message, cart: [], query });
  }
});

module.exports = router;
