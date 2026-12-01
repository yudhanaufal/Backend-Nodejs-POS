const Transaksi = require('../models/Transaksi');
const { isBusinessError } = require('../utils/errors');

    exports.createTransaksi = async (req, res) => {
        try {
            const { toko_id } = req.body;
            const canCrossToko = ['admin', 'owner'].includes(req.user.role);
            const tokenToko = req.user.toko_id != null ? req.user.toko_id : null;

            // Admin/owner boleh memilih toko; user toko-lain selalu memakai toko dari token.
            const effectiveToko = canCrossToko ? (toko_id || tokenToko) : tokenToko;

            if (!effectiveToko) {
                return res.status(400).json({
                    status: "Error",
                    message: "Toko transaksi tidak dapat ditentukan"
                });
            }

            if (!canCrossToko && tokenToko != null && String(toko_id) !== String(tokenToko)) {
                return res.status(403).json({
                    status: "Error",
                    message: "Anda tidak dapat membuat transaksi untuk toko lain"
                });
            }

            const payload = {
                ...req.body,
                user_id: req.user.id,
                toko_id: effectiveToko
            };
            delete payload.status; // status ditentukan server

            const result = await Transaksi.create(payload);
            res.status(201).json({
                status: "Success",
                message: "Transaksi berhasil dan stok telah diperbarui",
                data: result
            });
        } catch (error) {
            const business = isBusinessError(error);
            res.status(business ? 400 : 500).json({
                status: "Error",
                message: business ? error.message : "Terjadi kesalahan pada server"
            });
        }
    };

    exports.cancelTransaksi = async (req, res) => {
    try {
        const { id } = req.params;

        const existing = await Transaksi.getById(id);
        if (!existing) {
            return res.status(404).json({
                status: "Error",
                message: "Transaksi tidak ditemukan"
            });
        }

        if (req.user.role !== 'owner' && req.user.toko_id != null &&
            String(existing.toko_id) !== String(req.user.toko_id)) {
            return res.status(403).json({
                status: "Error",
                message: "Anda tidak dapat membatalkan transaksi toko lain"
            });
        }

        const result = await Transaksi.cancel(id, {
            user_id: req.user.id,
            alasan: req.body ? req.body.alasan : undefined
        });
        res.json({
            status: "Success",
            message: result.message
        });
    } catch (error) {
        const business = isBusinessError(error);
        res.status(business ? 400 : 500).json({
            status: "Error",
            message: business ? error.message : "Terjadi kesalahan pada server"
        });
    }
};


// const getRiwayat = async (req, res) => {
//     try {
//         const data = await Transaksi.getAll();
//         res.json(data);
//     } catch (error) {
//         res.status(500).json({ message: error.message });
//     }
// };
exports.getTransaksi = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const scopedToko = req.user.role === 'owner' ? null : (req.user.toko_id || null);

        const data = await Transaksi.getTransaksi(page, limit, scopedToko);
        res.json(data);
    } catch (error) {
        console.error('Get transaksi error:', error);
        res.status(500).json({ message: 'Gagal mengambil data transaksi' });
    }
};

exports.getTransaksiById = async (req, res) => {
    try {
        const id = req.params.id;
        const data = await Transaksi.getById(id);

        if (!data) {
            return res.status(404).json({
                message: "Transaksi tidak ditemukan"
            });
        }

        if (req.user.role !== 'owner' && req.user.toko_id != null &&
            String(data.toko_id) !== String(req.user.toko_id)) {
            return res.status(403).json({
                message: "Anda tidak dapat melihat transaksi toko lain"
            });
        }

        res.json({
            message: "Berhasil mengambil data transaksi",
            data: data
        });
    } catch (error) {
        console.error('Get transaksi by id error:', error);
        res.status(500).json({
            message: "Gagal mengambil data"
        });
    }
};

exports.getByToko= async (req, res) => {
    try {
        const { id } = req.params;
        const { tanggal, page, limit } = req.query;

        if (req.user.role !== 'owner' && req.user.toko_id != null &&
            String(id) !== String(req.user.toko_id)) {
            return res.status(403).json({
                status: "error",
                message: "Anda tidak dapat melihat transaksi toko lain"
            });
        }

        const result = await Transaksi.getByToko(
            id, 
            tanggal, // contoh: 2026-01-30
            page, 
            limit
        );

        res.status(200).json({
            status: "success",
            message: "Data transaksi berhasil diambil",
            ...result
        });
    } catch (error) {
        console.error('Get by toko error:', error);
        res.status(500).json({
            status: "error",
            message: "Gagal mengambil data transaksi"
        });
    }
};
