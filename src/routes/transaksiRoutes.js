const express = require('express');
const router = express.Router();
const transaksiController = require('../controllers/transaksiController');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
const { createTransaksiSchema } = require('../validators/schemas');

router.post('/', validate(createTransaksiSchema), transaksiController.createTransaksi);
// router.get('/detail', transaksiController.getRiwayat);
router.get('/',transaksiController.getTransaksi);
router.get('/:id',transaksiController.getTransaksiById);
router.patch('/cancel/:id', requireRole('admin', 'owner'), transaksiController.cancelTransaksi);
router.get('/toko/:id',transaksiController.getByToko);

module.exports = router;