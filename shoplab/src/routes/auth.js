const express = require('express');
const router = express.Router();

// ── VULN : Pas de rate limiting → brute force possible ──
// ── VULN : Mots de passe en clair en BDD ──
// ── VULN : Pas de CSRF protection ──

router.get('/login', (req, res) => {
  res.render('auth/login', { error: null, next: req.query.next || '/', user: null, cart: req.session.cart || [] });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  // SQLi possible ici aussi via username si on enlève le ?
  // ── VULN SQLi : concaténation directe si on utilisait template literal ──
  // On utilise une query préparée MAIS le message d'erreur révèle si l'user existe
  const [users] = await global.db.query(
    'SELECT * FROM users WHERE username = ?', [username]
  );

  if (users.length === 0) {
    // ── VULN : Énumération d'utilisateurs via message différent ──
    return res.render('auth/login', {
      error: 'Utilisateur introuvable',
      next: req.body.next || '/',
      user: null,
      cart: req.session.cart || []
    });
  }

  const user = users[0];

  // ── VULN : Comparaison mot de passe en clair ──
  if (user.password !== password) {
    return res.render('auth/login', {
      error: 'Mot de passe incorrect',
      next: req.body.next || '/',
      user: null,
      cart: req.session.cart || []
    });
  }

  // Session fixation : on ne régénère pas la session
  req.session.user = {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role
  };

  await global.db.query('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);

  const next = req.body.next || '/';
  // ── VULN Open Redirect : next non validé ──
  res.redirect(next);
});

router.get('/register', (req, res) => {
  res.render('auth/register', { error: null, user: null, cart: req.session.cart || [] });
});

router.post('/register', async (req, res) => {
  const { username, email, password, confirm } = req.body;

  if (password !== confirm) {
    return res.render('auth/register', { error: 'Les mots de passe ne correspondent pas', user: null, cart: [] });
  }

  try {
    // ── VULN : Mot de passe stocké en clair ──
    await global.db.query(
      'INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
      [username, email, password]
    );
    res.redirect('/auth/login');
  } catch (e) {
    // Expose l'erreur MySQL (duplicate entry révèle l'existence)
    res.render('auth/register', { error: `Erreur: ${e.message}`, user: null, cart: [] });
  }
});

// ── VULN : Reset de mot de passe sans vrai token sécurisé ──
router.get('/forgot', (req, res) => {
  res.render('auth/forgot', { message: null, user: null, cart: req.session.cart || [] });
});

router.post('/forgot', async (req, res) => {
  const { email } = req.body;
  const [[user]] = await global.db.query('SELECT * FROM users WHERE email = ?', [email]);

  if (user) {
    // Token prévisible : timestamp en base64
    const token = Buffer.from(Date.now().toString()).toString('base64');
    await global.db.query('UPDATE users SET reset_token = ? WHERE id = ?', [token, user.id]);

    // En prod on enverrait un mail, ici on affiche le token directement (info disclosure)
    return res.render('auth/forgot', {
      message: `Lien de reset (debug): /auth/reset?token=${token}&email=${email}`,
      user: null,
      cart: []
    });
  }

  res.render('auth/forgot', { message: 'Si cet email existe, un lien a été envoyé.', user: null, cart: [] });
});

router.get('/reset', async (req, res) => {
  const { token, email } = req.query;
  res.render('auth/reset', { token, email, error: null, user: null, cart: [] });
});

router.post('/reset', async (req, res) => {
  const { token, email, password } = req.body;
  const [[user]] = await global.db.query('SELECT * FROM users WHERE email = ? AND reset_token = ?', [email, token]);

  if (!user) return res.render('auth/reset', { token, email, error: 'Token invalide', user: null, cart: [] });

  // ── VULN : Pas d'expiration du token ──
  await global.db.query('UPDATE users SET password = ?, reset_token = NULL WHERE id = ?', [password, user.id]);
  res.redirect('/auth/login');
});

router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

module.exports = router;
