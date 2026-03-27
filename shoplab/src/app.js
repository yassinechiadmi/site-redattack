const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const bodyParser = require('body-parser');
const path = require('path');
const mysql2 = require('mysql2/promise');

const app = express();

// ── Mauvaise config : pas de helmet, headers verbeux, CORS permissif ──
app.use((req, res, next) => {
  res.setHeader('X-Powered-By', 'Express/ShopLab-v1.0');
  res.setHeader('Server', 'ShopLab-NodeJS/18.0');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  next();
});

// ── Session faiblement configurée ──
app.use(session({
  secret: process.env.SESSION_SECRET || 'secret',
  resave: true,
  saveUninitialized: true,
  cookie: {
    httpOnly: false,   // accessible via JS → XSS session hijack
    secure: false,
    maxAge: 1000 * 60 * 60 * 24 * 30  // 30 jours
  }
}));

app.use(cookieParser());
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));
app.use(bodyParser.json({ limit: '50mb' }));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Fichiers statiques + uploads accessibles publiquement
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

// ── DB Pool ──
let db;
async function initDB() {
  let retries = 10;
  while (retries > 0) {
    try {
      db = await mysql2.createPool({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'shoplab',
        password: process.env.DB_PASSWORD || 'shoplab123',
        database: process.env.DB_NAME || 'shoplab',
        waitForConnections: true,
        connectionLimit: 10
      });
      await db.query('SELECT 1');
      console.log('[DB] Connectée avec succès');
      return;
    } catch (e) {
      console.log(`[DB] Tentative échouée, retry dans 3s... (${retries} restants)`);
      retries--;
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  process.exit(1);
}

// Expose db globalement (bad practice intentionnelle)
global.db = null;
initDB().then(() => { global.db = db; });

// ── Routes ──
app.use('/', require('./routes/shop'));
app.use('/auth', require('./routes/auth'));
app.use('/account', require('./routes/account'));
app.use('/admin', require('./routes/admin'));
app.use('/api', require('./routes/api'));

// ── Gestion d'erreurs verbeuse (stack trace exposée) ──
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send(`
    <html><body style="font-family:monospace;padding:20px">
      <h2>❌ Erreur Serveur</h2>
      <pre>${err.stack || err.message}</pre>
      <p>Version: ShopLab v1.0 | Node ${process.version} | ${new Date()}</p>
    </body></html>
  `);
});

// ── Route debug exposée ──
app.get('/__debug', (req, res) => {
  const token = req.query.token || req.headers['x-debug-token'];
  if (token === process.env.ADMIN_TOKEN) {
    res.json({
      env: process.env,
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      cwd: process.cwd()
    });
  } else {
    // Révèle quand même des infos
    res.json({ status: 'ok', version: '1.0', node: process.version, env: process.env.NODE_ENV });
  }
});

app.listen(3000, () => {
  console.log('[ShopLab] Démarré sur http://localhost:3000');
});
