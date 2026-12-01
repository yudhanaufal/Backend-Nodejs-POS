require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET === 'your-secret-key') {
  throw new Error(
    'JWT_SECRET belum dikonfigurasi. Set JWT_SECRET yang kuat di file .env atau environment sebelum menjalankan server.'
  );
}

module.exports = {
  JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '12h'
};
