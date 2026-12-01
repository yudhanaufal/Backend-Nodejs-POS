const jwt = require('jsonwebtoken');
const db = require('../config/Connection');
const { JWT_SECRET } = require('../config/auth');

/**
 * Middleware autentikasi JWT.
 * - Memverifikasi token HS256.
 * - Memastikan user masih ada dan aktif (is_active).
 * - Mengisi req.user dari data database (bukan sekadar isi token).
 */
const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.header('Authorization') || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : null;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Akses ditolak. Token tidak ditemukan'
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });

    const [rows] = await db.query(
      'SELECT id, username, role, toko_id, is_active FROM users WHERE id = ? LIMIT 1',
      [decoded.id]
    );

    const user = rows[0];

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Sesi tidak valid. User tidak ditemukan'
      });
    }

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Akun tidak aktif'
      });
    }

    req.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      toko_id: user.toko_id
    };

    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Sesi telah berakhir. Silakan login kembali'
      });
    }

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Token tidak valid'
      });
    }

    console.error('Auth middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memverifikasi sesi'
    });
  }
};

/**
 * Middleware otorisasi berbasis role.
 * Contoh: requireRole('admin', 'owner')
 */
authMiddleware.requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Akses ditolak. Silakan login terlebih dahulu'
    });
  }

  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Akses ditolak. Role Anda tidak memiliki izin untuk aksi ini'
    });
  }

  return next();
};

module.exports = authMiddleware;
