const express = require('express');
const router = express.Router();
const tokoController = require('../controllers/tokoController');
const { requireRole } = require('../middleware/auth');

// Routes untuk Toko
router.get('/', tokoController.getAllToko);           // GET /api/toko
router.get('/search', tokoController.searchToko);     // GET /api/toko/search?q=
router.get('/group', tokoController.getTokoByGroupId);           // GET /api/toko/group
router.get('/group/:groupId', tokoController.getTokoByGroupId);  // GET /api/toko/group/:groupId
router.get('/:id', tokoController.getTokoById);       // GET /api/toko/:id
router.post('/', requireRole('admin', 'owner'), tokoController.createToko);          // POST /api/toko
router.put('/:id', requireRole('admin', 'owner'), tokoController.updateToko);        // PUT /api/toko/:id
router.delete('/:id', requireRole('admin', 'owner'), tokoController.deleteToko);     // DELETE /api/toko/:id

module.exports = router;