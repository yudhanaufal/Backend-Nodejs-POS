const express = require('express');
const router = express.Router();
const produkController = require('../controllers/produkController');
const { requireRole } = require('../middleware/auth');

const canManageProduk = requireRole('admin', 'owner', 'gudang');

// GET all produk
router.get('/', produkController.getAllProduk);

// SEARCH produk (must be before /:id)
router.get('/search/all', produkController.searchProduk);

// GET low stock products (must be before /:id)
router.get('/inventory/low-stock', produkController.getLowStock);

// GET produk by toko (must be before /:id)
router.get('/toko/:toko_id', produkController.getProdukByToko);

// GET produk by ID (must be after specific routes)
router.get('/:id', produkController.getProdukById);

// POST create produk (dengan gambar)
router.post('/', canManageProduk, produkController.createProduk);

// PUT update produk (dengan gambar)
router.put('/:id', canManageProduk, produkController.updateProduk);

// POST upload gambar untuk produk
router.post('/:id/upload', canManageProduk, produkController.uploadGambar);

// DELETE gambar produk
router.delete('/:id/gambar', canManageProduk, produkController.deleteGambar);

// PATCH update stok produk
router.patch('/:id/stok', canManageProduk, produkController.updateStok);

// DELETE produk
router.delete('/:id', requireRole('admin', 'owner'), produkController.deleteProduk);

// GET mutasi produk
router.get('/:produk_id/mutasi', produkController.getMutasiProduk);

module.exports = router;