const Absensi = require('../models/Absensi');
const Toko = require('../models/Toko');

exports.createAbsensi = async (req, res) => {
  try {
    const { user_id, toko_id, jenis, tanggal } = req.body;

    const canCrossToko = ['admin', 'owner'].includes(req.user.role);
    const tokenToko = req.user.toko_id != null ? req.user.toko_id : null;
    const effectiveToko = canCrossToko ? (toko_id || tokenToko) : tokenToko;

    if (!effectiveToko) {
      return res.status(400).json({
        success: false,
        message: 'Toko absensi tidak dapat ditentukan'
      });
    }

    if (!canCrossToko && String(toko_id) !== String(tokenToko)) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak dapat membuat absensi untuk toko lain'
      });
    }

    // Kolom foto NOT NULL: absensi wajib menyertakan foto
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Foto absensi wajib diupload (field: foto)'
      });
    }

    const foto = req.file.filename;

    const result = await Absensi.createAbsensi({
      // Kasir hanya boleh membuat absensi untuk dirinya sendiri
      user_id: canCrossToko && user_id ? user_id : req.user.id,
      toko_id: effectiveToko,
      jenis,
      foto,
      tanggal
    });

    res.status(201).json({ message: 'Absensi created successfully', data: result });
  } catch (error) {
    console.error('Error creating absensi:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

exports.getAbsensi = async (req, res) => {
  try {
    const { toko_id } = req.query; // Bisa kirim params toko_id di url (misal: /api/absensi?toko_id=1)

    // Non-owner hanya boleh melihat absensi tokonya sendiri
    if (req.user.role !== 'owner' && req.user.toko_id != null) {
      if (toko_id && String(toko_id) !== String(req.user.toko_id)) {
        return res.status(403).json({
          success: false,
          message: 'Anda tidak dapat melihat absensi toko lain'
        });
      }
    }

    const scopedToko = req.user.role === 'owner' ? toko_id : (req.user.toko_id || toko_id);
    const result = await Absensi.getAbsensi(scopedToko);
    res.status(200).json({ message: 'Success', data: result });
  } catch (error) {
    console.error('Error fetching absensi:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

exports.getAbsensiByUser = async (req, res) => {
  try {
    const { user_id } = req.params;
    let { start_date, end_date } = req.query;

    if (!user_id) {
      return res.status(400).json({
        success: false,
        message: 'user_id wajib diisi'
      });
    }

    if (!['admin', 'owner'].includes(req.user.role) &&
        String(user_id) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Anda hanya dapat melihat absensi sendiri'
      });
    }

    // default 1 bulan terakhir
    if (!start_date || !end_date) {
      const today = new Date();
      end_date = today.toISOString().split('T')[0];

      const lastMonth = new Date();
      lastMonth.setMonth(lastMonth.getMonth() - 1);

      start_date = lastMonth.toISOString().split('T')[0];
    }

    const data = await Absensi.getAbsensiByUser(
      user_id,
      start_date,
      end_date
    );

    return res.status(200).json({
      success: true,
      start_date,
      end_date,
      data
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data absensi'
    });
  }
};

exports.getAbsensiByToko = async (req, res) => {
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

    if (req.user.role !== 'owner' && req.user.toko_id != null &&
        String(toko_id) !== String(req.user.toko_id)) {
      return res.status(403).json({
        success: false,
        message: "Anda tidak dapat melihat absensi toko lain"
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
        message: "start_date dan end_date wajib diisi"
      });
    }

    const absensiData = await Absensi.getAbsensiByToko(toko_id, start_date, end_date);

    res.json({
      success: true,
      message: `Data absensi toko ${toko_id} berhasil diambil`,
      data: absensiData
    });
  } catch (error) {
    console.error('Get absensi by toko error:', error);
    res.status(500).json({
      success: false,
      message: "Gagal mengambil data absensi"
    });
  }
};