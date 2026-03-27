const express = require('express');
const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.session.user) return res.redirect('/auth/login');
  next();
}

router.get('/profile', requireAuth, async (req, res) => {
  const [[user]] = await global.db.query('SELECT * FROM users WHERE id = ?', [req.session.user.id]);
  res.render('account/profile', { user: req.session.user, profile: user, cart: req.session.cart || [], message: req.query.message || null });
});

router.post('/profile', requireAuth, async (req, res) => {
  const { email, password } = req.body;
  await global.db.query('UPDATE users SET email = ?, password = ? WHERE id = ?', [email, password, req.session.user.id]);
  res.redirect('/account/profile?message=Profil+mis+à+jour');
});

// ── VULN IDOR : on peut voir les commandes de n'importe quel user via ?user_id= ──
router.get('/orders', requireAuth, async (req, res) => {
  const targetUserId = req.query.user_id || req.session.user.id;

  const [orders] = await global.db.query(
    'SELECT o.*, u.username FROM orders o JOIN users u ON o.user_id = u.id WHERE o.user_id = ? ORDER BY o.created_at DESC',
    [targetUserId]
  );

  for (const order of orders) {
    const [items] = await global.db.query(
      'SELECT oi.*, p.name FROM order_items oi JOIN products p ON oi.product_id = p.id WHERE oi.order_id = ?',
      [order.id]
    );
    order.items = items;
  }

  res.render('account/orders', { user: req.session.user, orders, cart: req.session.cart || [], success: req.query.success || null });
});

module.exports = router;
