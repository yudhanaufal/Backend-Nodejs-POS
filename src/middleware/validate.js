/**
 * Middleware validasi body request berbasis zod.
 * Mengganti req.body dengan data yang sudah tervalidasi dan ter-strip
 * (field asing dibuang untuk mencegah mass assignment).
 */
const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: 'Validasi input gagal',
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join('.') || '(root)',
        message: issue.message
      }))
    });
  }

  req.body = result.data;
  return next();
};

module.exports = validate;
