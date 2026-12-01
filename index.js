const express = require('express');
const cors = require('cors');
require('dotenv').config();
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

// Fail-fast: jangan pernah jalankan server dengan secret default/kosong
if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'your-secret-key') {
  console.error(
    'FATAL: JWT_SECRET belum dikonfigurasi. Set JWT_SECRET yang kuat di .env atau environment sebelum menjalankan server.'
  );
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3155;

// ==================== MIDDLEWARE ====================
app.use(helmet({
  // Gambar produk/absensi perlu bisa diakses lintas origin oleh client
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// CORS allowlist. Set CORS_ORIGINS di .env (dipisah koma) untuk domain web Anda.
// Request tanpa Origin (mobile app, curl) tetap diizinkan.
const allowedOrigins = (process.env.CORS_ORIGINS ||
  'http://localhost:3000,http://localhost:3155,http://127.0.0.1:3000,http://127.0.0.1:3155')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origin tidak diizinkan oleh CORS'));
  }
}));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Rate limit umum untuk seluruh endpoint API
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS',
  message: {
    success: false,
    message: 'Terlalu banyak permintaan. Silakan coba lagi nanti.'
  }
});

// Logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.originalUrl}`);
  next();
});

// ==================== STATIC FILES ====================
// Hanya izinkan file gambar yang diserve; mencegah upload HTML/SVG/JS tereksekusi.
const allowedUploadExtensions = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);
const uploadsDir = path.join(__dirname, 'uploads');

app.use('/uploads', (req, res, next) => {
  const ext = path.extname(req.path).toLowerCase();
  if (!allowedUploadExtensions.has(ext)) {
    return res.status(404).json({
      success: false,
      message: 'File tidak ditemukan'
    });
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return next();
}, express.static(uploadsDir));

// ==================== IMPORT ROUTES ====================
const tokoRoutes = require('./src/routes/tokoRoutes');
const produkRoutes = require('./src/routes/produkRoutes');
const userRoutes = require('./src/routes/userRoutes');
const authRoutes = require('./src/routes/authRoutes');
const memberRoutes = require('./src/routes/memberRoutes');
const setoranRoutes = require('./src/routes/setoranRoutes');
const operasionalRoutes = require('./src/routes/operasionalRoutes');
const returnRoutes = require('./src/routes/returnRoutes');
const stokOpnameRoutes = require('./src/routes/stokOpnameRoutes');
const pembelianRoutes = require('./src/routes/pembelianRoutes');
const transaksiRoutes = require('./src/routes/transaksiRoutes');
const laporanRoutes = require('./src/routes/laporanRoutes');
const absensiRoutes = require('./src/routes/absensiRoutes');
const salesRoutes = require('./src/routes/salesRoutes');
const authMiddleware = require('./src/middleware/auth');
const { requireRole } = authMiddleware;

// ==================== BASIC ROUTES (PUBLIC) ====================
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: '🛒 Toko Management API',
    version: '1.2'
  });
});

app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Server sehat',
    timestamp: new Date().toISOString()
  });
});

// ==================== REGISTER ROUTES ====================
// Login harus tetap publik; profile sudah memakai auth di dalam router.
app.use('/api/auth', authRoutes);

// Semua endpoint /api di bawah ini wajib token valid.
app.use('/api', apiLimiter);
app.use('/api', authMiddleware);

app.use('/api/toko', tokoRoutes);
app.use('/api/produk', produkRoutes);
app.use('/api/users', userRoutes);
app.use('/api/member', memberRoutes);
app.use('/api/setoran', setoranRoutes);
app.use('/api/operasional', operasionalRoutes);
app.use('/api/return', returnRoutes);
app.use('/api/stok_opname', stokOpnameRoutes);
app.use('/api/pembelian', requireRole('admin', 'owner', 'gudang'), pembelianRoutes);
app.use('/api/transaksi', transaksiRoutes);
app.use('/api/laporan', requireRole('admin', 'owner'), laporanRoutes);
app.use('/api/absensi', absensiRoutes);
app.use('/api/sales', salesRoutes);

// ==================== 404 HANDLER ====================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint tidak ditemukan',
    path: req.originalUrl
  });
});

// ==================== ERROR HANDLER ====================
app.use((err, req, res, next) => {
  console.error('Error:', err);

  if (err.message === 'Origin tidak diizinkan oleh CORS') {
    return res.status(403).json({
      success: false,
      message: 'Origin tidak diizinkan'
    });
  }

  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      message: err.code === 'LIMIT_FILE_SIZE'
        ? 'Ukuran file terlalu besar (maksimal 5MB)'
        : 'Upload file gagal'
    });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Format JSON tidak valid'
    });
  }

  return res.status(500).json({
    success: false,
    message: 'Terjadi kesalahan pada server',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// ==================== START SERVER ====================
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`API running on port ${PORT}`);
});

// Graceful shutdown
const shutdown = (signal) => {
  console.log(`\n${signal} diterima, menutup server...`);
  server.close(() => {
    console.log('Server ditutup.');
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = app;
