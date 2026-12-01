/**
 * Helper untuk menentukan pesan error yang aman dikirim ke client.
 * Error database / internal tidak boleh membocorkan detail SQL/server.
 */
const isBusinessError = (error) => {
  if (!error) return false;
  if (error.sql) return false;
  if (error.code && String(error.code).startsWith('ER_')) return false;
  if (error.name === 'MulterError') return false;
  if (['TypeError', 'ReferenceError', 'SyntaxError', 'RangeError'].includes(error.name)) return false;
  return true;
};

const publicMessage = (error, fallback) => {
  if (isBusinessError(error) && error.message) return error.message;
  return fallback;
};

module.exports = { isBusinessError, publicMessage };
