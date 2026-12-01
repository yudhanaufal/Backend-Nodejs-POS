const { z } = require('zod');

const positiveInt = z.coerce.number().int().positive();
const nonNegativeNumber = z.coerce.number().min(0);
const optionalId = z.union([positiveInt, z.null()]).optional();
const optionalEmail = z.preprocess(
  (value) => (value === '' || value === null ? undefined : value),
  z.string().email().max(150).optional()
);

const loginSchema = z.object({
  // Sengaja tidak di-trim: username lama di database bisa memiliki spasi.
  username: z.string().min(1, 'Username wajib diisi').max(50),
  password: z.string().min(1, 'Password wajib diisi').max(200)
});

const createUserSchema = z.object({
  username: z.string().trim().min(3, 'Username minimal 3 karakter').max(50),
  password: z.string().min(6, 'Password minimal 6 karakter').max(200),
  nama_lengkap: z.string().trim().min(1, 'Nama lengkap wajib diisi').max(150),
  email: optionalEmail,
  telepon: z.string().max(30).optional().nullable(),
  role: z.enum(['admin', 'kasir', 'gudang', 'owner']).optional(),
  toko_id: optionalId
});

const updateUserSchema = createUserSchema.partial().extend({
  password: z.string().min(6, 'Password minimal 6 karakter').max(200).optional(),
  new_password: z.string().min(6, 'Password minimal 6 karakter').max(200).optional(),
  current_password: z.string().max(200).optional(),
  is_active: z.preprocess(
    (value) => (value === 'true' ? true : value === 'false' ? false : value),
    z.boolean()
  ).optional(),
  group_id: optionalId
});

const updatePasswordSchema = z
  .object({
    current_password: z.string().min(1).max(200).optional(),
    new_password: z.string().min(6, 'Password baru minimal 6 karakter').max(200).optional(),
    password: z.string().min(6, 'Password baru minimal 6 karakter').max(200).optional()
  })
  .refine((data) => Boolean(data.new_password || data.password), {
    message: 'Password baru wajib diisi (new_password / password)',
    path: ['new_password']
  });

const createTransaksiSchema = z.object({
  items: z
    .array(
      z.object({
        produk_id: positiveInt,
        qty: positiveInt,
        diskon: nonNegativeNumber.optional()
      })
    )
    .min(1, 'Minimal satu item transaksi'),
  member_id: optionalId,
  // user_id diambil dari token; toko_id opsional (fallback ke toko di token).
  user_id: positiveInt.optional(),
  toko_id: positiveInt.optional(),
  bayar: nonNegativeNumber,
  metode: z.string().trim().max(50).optional().nullable()
});

const createPembelianSchema = z.object({
  pembelian: z.object({
    // users_id diambil dari token; toko_id opsional (fallback ke token).
    users_id: positiveInt.optional(),
    toko_id: positiveInt.optional(),
    total: nonNegativeNumber.optional(),
    status: z.enum(['SELESAI', 'BATAL']).optional()
  }),
  detail: z
    .array(
      z.object({
        produk_id: positiveInt.optional().nullable(),
        nama_produk: z.string().trim().min(1).max(150).optional(),
        harga_beli: nonNegativeNumber.optional(),
        quantity: positiveInt
      })
    )
    .min(1, 'Minimal satu detail pembelian')
});

const createReturnSchema = z.object({
  tanggal: z.string().trim().min(1, 'Tanggal wajib diisi').max(30),
  // users_id diambil dari token; toko_id opsional (fallback ke token).
  users_id: positiveInt.optional(),
  toko_id: positiveInt.optional(),
  keterangan: z.string().max(255).optional().nullable(),
  // `status` sengaja tidak diterima dari client; return baru selalu 'pending'.
  details: z
    .array(
      z.object({
        produk_id: positiveInt,
        quantity: positiveInt,
        alasan_return: z.string().max(255).optional().nullable()
      })
    )
    .min(1, 'Detail produk return tidak boleh kosong')
});

const updateReturnStatusSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'completed']),
  admin_id: positiveInt.optional().nullable()
});

const createProdukSchema = z.object({
  nama_produk: z.string().trim().min(1, 'Nama produk wajib diisi').max(150),
  barcode: z.string().trim().min(1, 'Barcode wajib diisi').max(100),
  harga_beli: z.coerce.number().positive('Harga beli harus lebih dari 0'),
  harga_jual: z.coerce.number().positive('Harga jual harus lebih dari 0'),
  stok: z.coerce.number().int().min(0, 'Stok tidak boleh negatif').optional(),
  toko_id: positiveInt
});

module.exports = {
  loginSchema,
  createUserSchema,
  updateUserSchema,
  updatePasswordSchema,
  createTransaksiSchema,
  createPembelianSchema,
  createReturnSchema,
  updateReturnStatusSchema,
  createProdukSchema
};
