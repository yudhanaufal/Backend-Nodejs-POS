const express = require('express');
const router = express.Router();
const pembelianController = require('../controllers/pembeliancontroller');
const validate = require('../middleware/validate');
const { createPembelianSchema } = require('../validators/schemas');

// ============================================
// PEMBELIAN ROUTES
// ============================================
// Catatan: route statis harus didaftarkan sebelum route dinamis `/:id`
// agar tidak tertangkap sebagai id.

// Create pembelian baru
router.post('/', validate(createPembelianSchema), pembelianController.createPembelian);

// Get semua pembelian
router.get('/', pembelianController.getAllPembelian);

// ============================================
// STATIC ROUTES (harus sebelum /:id)
// ============================================
// Get harga produk
router.get('/produk/harga', pembelianController.getHargaProduk);

// Search produk
router.get('/produk/search', pembelianController.searchProduk);

// Get semua toko
router.get('/toko', pembelianController.getAllToko);

// Health check
router.get('/health', pembelianController.healthCheck);

// Get statistik pembelian by toko
router.get('/toko/:toko_id/statistik', pembelianController.getStatistikPembelian);

// ============================================
// DYNAMIC ROUTES
// ============================================
// Update harga beli item
router.put('/:pembelianId/detail/:detailId/harga', pembelianController.updateHargaBeli);

// Update status pembelian
router.put('/:id/status', pembelianController.updateStatusPembelian);

// Get pembelian by Toko ID
router.get('/toko/:toko_id', pembelianController.getPembelianByToko);

// Get pembelian by ID
router.get('/:id', pembelianController.getPembelianById);

// Delete pembelian
router.delete('/pembelian/:id', pembelianController.deletePembelian);

module.exports = router;
