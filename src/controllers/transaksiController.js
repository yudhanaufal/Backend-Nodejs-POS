const Transaksi = require('../models/Transaksi');

    exports.createTransaksi = async (req, res) => {
        try {
            const result = await Transaksi.create(req.body);
            const message = result.status === 'Pengiriman'
                ? "Transaksi pengiriman berhasil dibuat dan stok belum dikurangi"
                : "Transaksi berhasil dan stok telah diperbarui";

            res.status(201).json({
                status: "Success",
                message,
                data: result
            });
        } catch (error) {
            res.status(400).json({ // 400 jika error bisnis (seperti stok habis)
                status: "Error",
                message: error.message
            });
        }
    };

    exports.updateStatusTransaksi = async (req, res) => {
        try {
            const { id } = req.params;
            const { status } = req.body;

            if (!status) {
                return res.status(400).json({
                    status: "Error",
                    message: "Status harus diisi"
                });
            }

            const result = await Transaksi.updateStatus(id, status);
            res.json({
                status: "Success",
                message: result.message,
                data: result
            });
        } catch (error) {
            res.status(400).json({
                status: "Error",
                message: error.message
            });
        }
    };

    exports.cancelTransaksi = async (req, res) => {
    try {
        const { id } = req.params;
        const result = await Transaksi.cancel(id, req.body);
        res.json({
            status: "Success",
            message: result.message
        });
    } catch (error) {
        res.status(400).json({
            status: "Error",
            message: error.message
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
        const data = await Transaksi.getTransaksi();
        res.json(data);
    } catch (error) {
        res.status(500).json({ message: error.message });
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

        res.json({
            message: "Berhasil mengambil data transaksi",
            data: data
        });
    } catch (error) {
        res.status(500).json({ 
            message: "Gagal mengambil data", 
            error: error.message 
        });
    }
};

exports.getByToko= async (req, res) => {
    try {
        const { id } = req.params;
        const { tanggal, page, limit } = req.query;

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
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
};
