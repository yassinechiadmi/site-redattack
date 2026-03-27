const express = require('express');
const router = express.Router();

// ── VULN : API sans auth sur des endpoints sensibles ──

// Endpoint de recherche rapide — SQLi
router.get('/search', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json([]);

  // ── VULN SQLi ──
  try {
    const [products] = await global.db.query(`SELECT id, name, price, category FROM products WHERE name LIKE '%${q}%' LIMIT 10`);
    res.json(products);
  } catch (e) {
    res.status(500).json({ error: e.message, query: `SELECT ... WHERE name LIKE '%${q}%'` });
  }
});

// ── VULN IDOR : récupération de n'importe quel user sans auth ──
router.get('/user/:id', async (req, res) => {
  const [[user]] = await global.db.query(
    'SELECT id, username, email, role, created_at, last_login FROM users WHERE id = ?',
    [req.params.id]
  );
  if (!user) return res.status(404).json({ error: 'Not found' });
  res.json(user);
});

// Endpoint "santé" qui révèle trop d'infos
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    version: '1.0.0',
    db_host: process.env.DB_HOST,
    db_name: process.env.DB_NAME,
    node_version: process.version,
    uptime: process.uptime(),
    env: process.env.NODE_ENV,
    timestamp: new Date()
  });
});

// ── VULN : Mise à jour de prix sans vérification de rôle ──
router.post('/product/:id/price', async (req, res) => {
  const user = req.session.user;
  // Pseudo-vérif : seulement un header
  if (!req.headers['x-api-key']) {
    return res.status(401).json({ error: 'API key required' });
  }
  // N'importe quelle valeur de x-api-key est acceptée
  const { price } = req.body;
  await global.db.query('UPDATE products SET price = ? WHERE id = ?', [price, req.params.id]);
  res.json({ success: true });
});

// ── VULN : Export de tous les utilisateurs sans auth solide ──
router.get('/export/users', async (req, res) => {
  const token = req.query.token;
  // Token statique hardcodé
  if (token !== 'export-2024') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const [users] = await global.db.query('SELECT * FROM users');
  res.json(users); // Inclut les mots de passe en clair
});

module.exports = router;
