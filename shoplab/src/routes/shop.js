const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

// Page d'accueil
router.get('/', async (req, res) => {
  try {
    const [featured] = await global.db.query('SELECT * FROM products ORDER BY id DESC LIMIT 4');
    const [categories] = await global.db.query('SELECT DISTINCT category FROM products');
    res.render('index', { products: featured, categories, user: req.session.user || null, cart: req.session.cart || [] });
  } catch (e) {
    res.render('index', { products: [], categories: [], user: req.session.user || null, cart: [] });
  }
});

// Liste produits avec filtre — SQLi dans le tri
router.get('/products', async (req, res) => {
  const { category, search, sort } = req.query;

  // ── VULN SQLi : le paramètre sort est injecté directement ──
  let orderBy = sort || 'id';
  let query = 'SELECT * FROM products WHERE 1=1';
  const params = [];

  if (category) {
    query += ' AND category = ?';
    params.push(category);
  }

  if (search) {
    // ── VULN SQLi : search sans préparation ──
    query += ` AND (name LIKE '%${search}%' OR description LIKE '%${search}%')`;
  }

  query += ` ORDER BY ${orderBy}`;

  try {
    const [products] = await global.db.query(query, params);
    const [categories] = await global.db.query('SELECT DISTINCT category FROM products');
    res.render('products', { products, categories, search: search || '', category: category || '', sort: sort || '', user: req.session.user || null, cart: req.session.cart || [] });
  } catch (e) {
    // Erreur SQL exposée
    res.status(500).send(`<pre>Erreur SQL: ${e.message}\nRequête: ${query}</pre>`);
  }
});

// Détail produit + avis — XSS stocké dans les reviews
router.get('/product/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const [[product]] = await global.db.query('SELECT * FROM products WHERE id = ?', [id]);
    if (!product) return res.status(404).render('404', { user: req.session.user || null, cart: req.session.cart || [] });

    const [reviews] = await global.db.query('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC', [id]);
    res.render('product', { product, reviews, user: req.session.user || null, cart: req.session.cart || [], message: req.query.message || null });
  } catch (e) {
    res.status(500).send(`<pre>${e.stack}</pre>`);
  }
});

// Poster un avis — XSS stocké, pas de sanitisation
router.post('/product/:id/review', async (req, res) => {
  const { id } = req.params;
  const { content, rating } = req.body;
  const user = req.session.user;

  if (!user) return res.redirect(`/auth/login?next=/product/${id}`);

  // ── VULN XSS stocké : content non échappé, inséré tel quel ──
  await global.db.query(
    'INSERT INTO reviews (product_id, user_id, username, content, rating) VALUES (?, ?, ?, ?, ?)',
    [id, user.id, user.username, content, rating || 5]
  );

  res.redirect(`/product/${id}?message=Avis+publié`);
});

// Panier
router.get('/cart', (req, res) => {
  res.render('cart', { cart: req.session.cart || [], user: req.session.user || null });
});

router.post('/cart/add', async (req, res) => {
  const { productId, quantity } = req.body;
  const [[product]] = await global.db.query('SELECT * FROM products WHERE id = ?', [productId]);
  if (!product) return res.redirect('/products');

  if (!req.session.cart) req.session.cart = [];
  const existing = req.session.cart.find(i => i.id === product.id);
  if (existing) {
    existing.quantity += parseInt(quantity) || 1;
  } else {
    req.session.cart.push({ ...product, quantity: parseInt(quantity) || 1 });
  }
  res.redirect('/cart');
});

router.post('/cart/remove', (req, res) => {
  const { productId } = req.body;
  req.session.cart = (req.session.cart || []).filter(i => i.id != productId);
  res.redirect('/cart');
});

// Commande
router.post('/checkout', async (req, res) => {
  const user = req.session.user;
  if (!user) return res.redirect('/auth/login?next=/cart');

  const cart = req.session.cart || [];
  if (cart.length === 0) return res.redirect('/cart');

  const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const [orderResult] = await global.db.query(
    'INSERT INTO orders (user_id, total, status) VALUES (?, ?, "pending")',
    [user.id, total]
  );
  const orderId = orderResult.insertId;

  for (const item of cart) {
    await global.db.query(
      'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
      [orderId, item.id, item.quantity, item.price]
    );
  }

  req.session.cart = [];
  res.redirect(`/account/orders?success=Commande+#${orderId}+confirmée`);
});

// ── VULN LFI : paramètre page chargé depuis le système de fichiers ──
router.get('/page', (req, res) => {
  const page = req.query.name || 'home';
  // Lecture directe du filesystem sans validation
  const filePath = path.join(__dirname, '../views/pages/', page + '.html');
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    res.render('static-page', { content, title: page, user: req.session.user || null, cart: req.session.cart || [] });
  } catch (e) {
    // Message d'erreur verbeux révèle le path
    res.status(404).send(`<pre>Fichier non trouvé: ${filePath}\n${e.message}</pre>`);
  }
});

// Newsletter — SSRF potentiel via webhook_url
router.post('/newsletter', async (req, res) => {
  const { email, webhook_url } = req.body;

  await global.db.query('INSERT INTO newsletter (email) VALUES (?)', [email]);

  // ── VULN SSRF : webhook_url non validé, peut pointer vers réseau interne ──
  if (webhook_url) {
    try {
      const axios = require('axios');
      await axios.post(webhook_url, { event: 'newsletter_signup', email }, { timeout: 3000 });
    } catch (e) {
      // Silencieux
    }
  }

  res.redirect('/?subscribed=1');
});

module.exports = router;
