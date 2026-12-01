const express = require('express');
const router = express.Router();
const absensiController = require('../controllers/absensiController');
const { uploadFotoAbsensi } = require('../middleware/uploadAbsensi');

// Bungkus multer agar error (tipe file/size) menjadi 400, bukan 500
const handleFotoUpload = (req, res, next) => {
  uploadFotoAbsensi(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Upload foto gagal'
      });
    }
    return next();
  });
};

// Routes - spesifik dulu baru param dinamis
router.post('/', handleFotoUpload, absensiController.createAbsensi);
router.get('/', absensiController.getAbsensi);
router.get('/toko/:toko_id', absensiController.getAbsensiByToko);
router.get('/:user_id', absensiController.getAbsensiByUser);

module.exports = router;
