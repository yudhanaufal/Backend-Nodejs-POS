const ReturnModel = require('../models/Return');
const Toko = require('../models/Toko');
const User = require('../models/Users');
const Produk = require('../models/Produk');

// Kolom return.tanggal bertipe DATE. Terima DD-MM-YYYY maupun YYYY-MM-DD.
const normalizeReturnDate = (value) => {
  const raw = String(value || '').trim();
  const dmy = raw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return raw;
};

/**
 * @desc    Create new return dengan detail
 * @route   POST /api/return
 * @access  Public
 */
exports.createReturn = async (req, res) => {
  try {
    const { tanggal, toko_id, keterangan, details } = req.body;

    const canCrossToko = ['admin', 'owner'].includes(req.user.role);
    const tokenToko = req.user.toko_id != null ? req.user.toko_id : null;
    const effectiveToko = canCrossToko ? (toko_id || tokenToko) : tokenToko;

    if (!effectiveToko) {
      return res.status(400).json({
        success: false,
        message: "Toko return tidak dapat ditentukan"
      });
    }

    if (!canCrossToko && String(toko_id) !== String(tokenToko)) {
      return res.status(403).json({
        success: false,
        message: "Anda tidak dapat membuat return untuk toko lain"
      });
    }

    // Validasi input wajib
    if (!tanggal || !details || !Array.isArray(details)) {
      return res.status(400).json({
        success: false,
        message: "Tanggal, user, toko, dan detail produk wajib diisi"
      });
    }

    // Validasi details tidak boleh kosong
    if (details.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Detail produk return tidak boleh kosong"
      });
    }

    // Cek apakah toko exists
    const tokoExists = await Toko.exists(effectiveToko);
    if (!tokoExists) {
      return res.status(404).json({
        success: false,
        message: "Toko tidak ditemukan"
      });
    }

    // Validasi setiap detail
    const validatedDetails = [];

    for (const detail of details) {
      if (!detail.produk_id) {
        return res.status(400).json({
          success: false,
          message: "Setiap detail harus memiliki produk_id"
        });
      }

      // Cek apakah produk ada
      const produkExists = await Produk.exists(detail.produk_id);
      if (!produkExists) {
        return res.status(404).json({
          success: false,
          message: `Produk dengan ID ${detail.produk_id} tidak ditemukan`
        });
      }

      // Cek apakah produk milik toko yang sama
      const produkToko = await Produk.belongsToToko(detail.produk_id, effectiveToko);
      if (!produkToko) {
        return res.status(400).json({
          success: false,
          message: `Produk dengan ID ${detail.produk_id} tidak termasuk dalam toko ${toko_id}`
        });
      }

      const quantity = parseInt(detail.quantity) || 1;

      if (quantity <= 0) {
        return res.status(400).json({
          success: false,
          message: "Quantity harus lebih dari 0"
        });
      }

      validatedDetails.push({
        produk_id: parseInt(detail.produk_id),
        quantity: quantity,
        alasan_return: detail.alasan_return || null
        // Nama produk dan harga_beli akan diambil otomatis di model
      });
    }

    // Create return - TIDAK PERLU kirim total, akan dihitung otomatis
    // TIDAK PERLU kirim nama_produk, akan diambil otomatis dari database
    const returnId = await ReturnModel.create({
      tanggal: normalizeReturnDate(tanggal),
      users_id: req.user.id,
      toko_id: parseInt(effectiveToko),
      keterangan: keterangan || null,
      status: 'pending', // return baru selalu pending
      details: validatedDetails
    });

    // Get the created return
    const newReturn = await ReturnModel.getById(returnId);

    res.status(201).json({
      success: true,
      message: "Return berhasil dibuat",
      data: newReturn
    });
  } catch (error) {
    console.error('Create Return Error:', error);

    // Handle stok tidak mencukupi dari model
    if (error.insufficientStock || error.statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: error.message || "Stok tidak mencukupi",
        errors: error.insufficientStock || undefined,
        error: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }

    res.status(500).json({
      success: false,
      message: "Gagal membuat return",
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};
/**
 * @desc    Get all return
 * @route   GET /api/return
 * @access  Public
 */
exports.getAllReturn = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const toko_id = req.query.toko_id;
    const status = req.query.status;
    const start_date = req.query.start_date;
    const end_date = req.query.end_date;
    const users_id = req.query.users_id;

    const filters = {};
    if (toko_id) filters.toko_id = toko_id;
    if (status) filters.status = status;
    if (users_id) filters.users_id = users_id;
    if (start_date && end_date) {
      filters.start_date = start_date;
      filters.end_date = end_date;
    }

    const result = await ReturnModel.getAll(page, limit, filters);

    res.json({
      success: true,
      message: "Data return berhasil diambil",
      data: result.data,
      pagination: result.pagination
    });
  } catch (error) {
    console.error('Get all return error:', error);
    res.status(500).json({
      success: false,
      message: "Gagal mengambil data return"
    });
  }
};

/**
 * @desc    Get return by ID
 * @route   GET /api/return/:id
 * @access  Public
 */
exports.getReturnById = async (req, res) => {
  try {
    const { id } = req.params;

    // Validasi ID
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: "ID return tidak valid"
      });
    }

    const returnItem = await ReturnModel.getById(id);

    if (!returnItem) {
      return res.status(404).json({
        success: false,
        message: "Return tidak ditemukan"
      });
    }

    res.json({
      success: true,
      message: "Return berhasil ditemukan",
      data: returnItem
    });
  } catch (error) {
    console.error('Get return by id error:', error);
    res.status(500).json({
      success: false,
      message: "Gagal mengambil data return"
    });
  }
};

/**
 * @desc    Get return by toko
 * @route   GET /api/return/toko/:toko_id
 * @access  Public
 */

exports.getReturnByToko = async (req, res) => {
  try {
    const { toko_id } = req.params;
    const {
      page = 1,
      limit = 10,
      status,
      start_date,
      end_date
    } = req.query;

    const result = await ReturnModel.getByTokoId(
      toko_id,
      Number(page),
      Number(limit),
      {
        status,
        start_date,
        end_date
      }
    );

    res.json({
      success: true,
      ...result
    });

  } catch (error) {
    console.error('Get Return Error:', error);

    res.status(500).json({
      success: false,
      message: 'Gagal mengambil data return',
      error: process.env.NODE_ENV === 'development'
        ? error.message
        : undefined
    });
  }
};



/**
 * @desc    Get return by status
 * @route   GET /api/return/status/:status
 * @access  Public
 */
exports.getReturnByStatus = async (req, res) => {
  try {
    const { status } = req.params;
    const { toko_id } = req.query;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    // Validasi status
    const validStatus = ['pending', 'approved', 'rejected', 'completed'];
    if (!validStatus.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status tidak valid. Pilih dari: ${validStatus.join(', ')}`
      });
    }

    // Validasi toko_id jika ada
    if (toko_id) {
      if (isNaN(toko_id)) {
        return res.status(400).json({
          success: false,
          message: "ID toko tidak valid"
        });
      }

      const tokoExists = await Toko.exists(toko_id);
      if (!tokoExists) {
        return res.status(404).json({
          success: false,
          message: "Toko tidak ditemukan"
        });
      }
    } else {
      return res.status(400).json({
        success: false,
        message: "toko_id wajib diisi"
      });
    }

    const result = await ReturnModel.getByStatus(parseInt(toko_id), status, page, limit);

    res.json({
      success: true,
      message: `Data return dengan status ${status} berhasil diambil`,
      data: result.data,
      pagination: result.pagination
    });
  } catch (error) {
    console.error('Get return by status error:', error);
    res.status(500).json({
      success: false,
      message: "Gagal mengambil data return"
    });
  }
};
// Di src/controllers/returnController.js, perbaiki updateStatus:

/**
 * @desc    Update status return
 * @route   PATCH /api/return/:id/status
 * @access  Private/Admin
 */
exports.updateStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const adminId = req.user.id; // dari token, bukan dari body

    // Validasi status
    const validStatus = ['pending', 'approved', 'rejected', 'completed'];
    if (!validStatus.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status tidak valid. Pilih dari: ${validStatus.join(', ')}`
      });
    }

    // Cek apakah return exists
    const returnExists = await ReturnModel.exists(id);
    if (!returnExists) {
      return res.status(404).json({
        success: false,
        message: "Return tidak ditemukan"
      });
    }

    // Get current return untuk validasi
    const currentReturn = await ReturnModel.getById(id);

    // Otorisasi admin/owner sudah dijaga oleh requireRole di route.
    // Update status (termasuk log mutasi stok)
    const updated = await ReturnModel.updateStatus(id, status, adminId);

    if (!updated) {
      return res.status(400).json({
        success: false,
        message: "Gagal mengupdate status return"
      });
    }

    const updatedReturn = await ReturnModel.getById(id);

    // Response message berdasarkan status
    let message = `Status return berhasil diubah menjadi ${status}`;

    // Tambahkan pesan khusus untuk status yang melibatkan perubahan stok
    if (status === 'approved') {
      message += " (Stok produk telah ditambahkan dan dicatat dalam mutasi stok)";
    } else if ((status === 'rejected' || status === 'pending') && currentReturn.status === 'approved') {
      message += " (Perubahan stok telah dikembalikan dan dicatat dalam mutasi stok)";
    }

    res.json({
      success: true,
      message: message,
      data: updatedReturn
    });
  } catch (error) {
    console.error('Update status error:', error);

    // Handle error yang lebih spesifik
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({
        success: false,
        message: "Data referensi tidak valid (produk atau toko tidak ditemukan)"
      });
    }

    res.status(500).json({
      success: false,
      message: "Gagal mengupdate status return",
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};
/**
 * @desc    Update return (hanya untuk pending)
 * @route   PUT /api/return/:id
 * @access  Public
 */
exports.updateReturn = async (req, res) => {
  try {
    const { id } = req.params;
    const { tanggal, total, keterangan, details } = req.body;

    // Cek apakah return exists
    const returnExists = await ReturnModel.exists(id);
    if (!returnExists) {
      return res.status(404).json({
        success: false,
        message: "Return tidak ditemukan"
      });
    }

    // Validasi input
    if (!tanggal || !details || !Array.isArray(details)) {
      return res.status(400).json({
        success: false,
        message: "Tanggal dan detail produk wajib diisi"
      });
    }

    if (details.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Detail produk return tidak boleh kosong"
      });
    }

    // Ambil data return saat ini untuk mendapatkan toko_id
    const currentReturn = await ReturnModel.getById(id);
    if (!currentReturn) {
      return res.status(404).json({
        success: false,
        message: "Return tidak ditemukan"
      });
    }

    // Hitung total dari harga di database, bukan dari input client
    let calculatedTotal = 0;
    const formattedDetails = [];

    for (const detail of details) {
      if (!detail.produk_id) {
        return res.status(400).json({
          success: false,
          message: "Setiap detail harus memiliki produk_id"
        });
      }

      const produk = await Produk.getById(detail.produk_id);
      if (!produk) {
        return res.status(404).json({
          success: false,
          message: `Produk dengan ID ${detail.produk_id} tidak ditemukan`
        });
      }

      // Produk harus milik toko yang sama dengan return
      if (String(produk.toko_id) !== String(currentReturn.toko_id)) {
        return res.status(400).json({
          success: false,
          message: `Produk dengan ID ${detail.produk_id} tidak termasuk dalam toko ${currentReturn.toko_id}`
        });
      }

      const quantity = parseInt(detail.quantity, 10);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        return res.status(400).json({
          success: false,
          message: "Quantity harus lebih dari 0"
        });
      }

      const hargaBeli = Number(produk.harga_beli);
      if (!Number.isFinite(hargaBeli) || hargaBeli <= 0) {
        return res.status(400).json({
          success: false,
          message: `Harga beli produk ${produk.nama_produk} tidak valid`
        });
      }

      calculatedTotal += quantity * hargaBeli;

      formattedDetails.push({
        produk_id: parseInt(detail.produk_id),
        nama_produk: produk.nama_produk,
        quantity,
        harga_beli: hargaBeli,
        alasan_return: detail.alasan_return || null
      });
    }

    // Update return
    const updated = await ReturnModel.update(id, {
      tanggal: normalizeReturnDate(tanggal),
      total: calculatedTotal,
      keterangan: keterangan || null,
      details: formattedDetails
    });

    if (!updated) {
      return res.status(400).json({
        success: false,
        message: "Gagal mengupdate return. Pastikan status masih pending"
      });
    }

    const updatedReturn = await ReturnModel.getById(id);

    res.json({
      success: true,
      message: "Return berhasil diupdate",
      data: updatedReturn
    });
  } catch (error) {
    console.error('Update return error:', error);
    res.status(500).json({
      success: false,
      message: "Gagal mengupdate return"
    });
  }
};

/**
 * @desc    Delete return (hanya untuk pending)
 * @route   DELETE /api/return/:id
 * @access  Public
 */
exports.deleteReturn = async (req, res) => {
  try {
    const { id } = req.params;

    // Cek apakah return exists
    const returnExists = await ReturnModel.exists(id);
    if (!returnExists) {
      return res.status(404).json({
        success: false,
        message: "Return tidak ditemukan"
      });
    }

    const deleted = await ReturnModel.delete(id);

    if (!deleted) {
      return res.status(400).json({
        success: false,
        message: "Gagal menghapus return. Pastikan status masih pending"
      });
    }

    res.json({
      success: true,
      message: "Return berhasil dihapus"
    });
  } catch (error) {
    console.error('Delete return error:', error);
    res.status(500).json({
      success: false,
      message: "Gagal menghapus return"
    });
  }
};

/**
 * @desc    Get return history by produk
 * @route   GET /api/return/produk/:produk_id
 * @access  Public
 */
exports.getReturnByProduk = async (req, res) => {
  try {
    const { produk_id } = req.params;
    const { toko_id } = req.query;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    // Validasi produk_id
    if (!produk_id || isNaN(produk_id)) {
      return res.status(400).json({
        success: false,
        message: "ID produk tidak valid"
      });
    }

    // Cek apakah produk exists
    const produkExists = await Produk.exists(produk_id);
    if (!produkExists) {
      return res.status(404).json({
        success: false,
        message: "Produk tidak ditemukan"
      });
    }

    const result = await ReturnModel.getByProduk(parseInt(produk_id), toko_id, page, limit);

    res.json({
      success: true,
      message: `Riwayat return produk ${produk_id} berhasil diambil`,
      data: result.data,
      pagination: result.pagination
    });
  } catch (error) {
    console.error('Get return by produk error:', error);
    res.status(500).json({
      success: false,
      message: "Gagal mengambil riwayat return produk"
    });
  }
};

/**
 * @desc    Get summary return
 * @route   GET /api/return/summary/:toko_id
 * @access  Public
 */
exports.getSummary = async (req, res) => {
  try {
    const { toko_id } = req.params;
    const { start_date, end_date } = req.query;

    // Validasi toko_id
    if (!toko_id || isNaN(toko_id)) {
      return res.status(400).json({
        success: false,
        message: "ID toko tidak valid"
      });
    }

    // Cek apakah toko exists
    const tokoExists = await Toko.exists(toko_id);
    if (!tokoExists) {
      return res.status(404).json({
        success: false,
        message: "Toko tidak ditemukan"
      });
    }

    // Validasi tanggal
    if (!start_date || !end_date) {
      return res.status(400).json({
        success: false,
        message: "Start date dan end date wajib diisi"
      });
    }

    const summary = await ReturnModel.getSummary(parseInt(toko_id), start_date, end_date);

    res.json({
      success: true,
      message: `Summary return toko ${toko_id}`,
      data: summary,
      periode: {
        start_date,
        end_date
      }
    });
  } catch (error) {
    console.error('Get summary error:', error);
    res.status(500).json({
      success: false,
      message: "Gagal mengambil summary return"
    });
  }
};