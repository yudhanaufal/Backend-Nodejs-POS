const db = require('../config/Connection');

class Transaksi {
    /**
     * Generate nomor invoice di dalam transaksi pemanggil.
     * Pemanggil wajib sudah mengunci row toko (SELECT ... FOR UPDATE)
     * agar dua checkout bersamaan tidak mendapat nomor yang sama.
     */
    static async generateInvoice(toko_id, connection = db) {
        const [[{ ymd }]] = await connection.query(
            "SELECT DATE_FORMAT(CURDATE(), '%Y%m%d') AS ymd"
        );

        // Ambil invoice terakhir hari ini (bukan COUNT) agar tetap unik
        // meskipun ada transaksi yang dibatalkan.
        const [rows] = await connection.query(
            "SELECT Invoice FROM transaksi WHERE toko_id = ? AND DATE(Tanggal) = CURDATE() ORDER BY id DESC LIMIT 1",
            [toko_id]
        );

        let nextNumber = 1;
        if (rows[0] && rows[0].Invoice) {
            const parts = String(rows[0].Invoice).split('/');
            const lastNumber = parseInt(parts[parts.length - 1], 10);
            if (Number.isFinite(lastNumber)) nextNumber = lastNumber + 1;
        }

        // Format: INV/T1/20260130/001
        return `INV/T${toko_id}/${ymd}/${String(nextNumber).padStart(3, '0')}`;
    }

   static async create(data) {
    const { items, member_id, user_id, bayar, metode, toko_id } = data;
    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        if (!Array.isArray(items) || items.length === 0) {
            throw new Error('Minimal satu item transaksi harus diisi');
        }

        const bayarNum = Number(bayar);
        if (!Number.isFinite(bayarNum) || bayarNum < 0) {
            throw new Error('Nominal bayar tidak valid');
        }

        // 1. Ambil & lock Data Toko.
        // Lock ini men-serialisasi pembuatan nomor invoice per toko.
        const [toko] = await connection.query(
            'SELECT nama_toko, telepon, alamat FROM toko WHERE id = ? FOR UPDATE',
            [toko_id]
        );

        if (!toko[0]) {
            throw new Error('Toko tidak ditemukan');
        }
        
        const namaToko = toko[0].nama_toko;
        const noTlpToko = toko[0].telepon;
        const alamatToko = toko[0].alamat;

        // 2. Ambil Nama Kasir (User)
        const [user] = await connection.query(
            'SELECT nama_lengkap FROM users WHERE id = ? AND is_active = 1',
            [user_id]
        );
        if (!user[0]) throw new Error('Kasir tidak ditemukan atau tidak aktif');
        const namaKasir = user[0].nama_lengkap;

        // 3. Ambil Nama Member
        let namaMember = 'Non-Member';
        if (member_id) {
            const [member] = await connection.query('SELECT nama_member FROM member WHERE id = ?', [member_id]);
            namaMember = member[0]?.nama_member || 'Non-Member';
        }

        let totalTransaksi = 0;
        let totalLabaTransaksi = 0;
        let totalDiskonTransaksi = 0;
        const preparedItems = [];

        // 4. Olah Items (Ambil Data Produk, lock, & hitung otomatis)
        // Urutkan berdasarkan produk_id agar urutan lock konsisten (hindari deadlock).
        const sortedItems = [...items].sort(
            (a, b) => Number(a.produk_id) - Number(b.produk_id)
        );

        for (const item of sortedItems) {
            const qty = Number(item.qty);
            if (!Number.isInteger(qty) || qty <= 0) {
                throw new Error('Quantity harus berupa bilangan bulat lebih dari 0');
            }

            const [produk] = await connection.query(
                'SELECT nama_produk, harga_jual, harga_beli, stok FROM produk WHERE id = ? AND toko_id = ? AND deleted_at IS NULL FOR UPDATE',
                [item.produk_id, toko_id]
            );

            if (!produk[0]) throw new Error(`Produk ID ${item.produk_id} tidak ditemukan di toko ini`);

            const p = produk[0];
            const hargaJual = Number(p.harga_jual);
            const hargaBeli = Number(p.harga_beli);
            const diskonPerItem = Number(item.diskon || 0);

            if (!Number.isFinite(diskonPerItem) || diskonPerItem < 0) {
                throw new Error('Diskon tidak boleh negatif');
            }
            if (diskonPerItem > hargaJual) {
                throw new Error(`Diskon melebihi harga jual untuk ${p.nama_produk}`);
            }
            if (Number(p.stok) < qty) throw new Error(`Stok ${p.nama_produk} tidak mencukupi`);

            const subtotal = (hargaJual - diskonPerItem) * qty;
            const labaPerItem = (hargaJual - hargaBeli - diskonPerItem) * qty;

            totalTransaksi += subtotal;
            totalLabaTransaksi += labaPerItem;
            totalDiskonTransaksi += diskonPerItem * qty;

            preparedItems.push({
                produk_id: item.produk_id,
                qty: qty,
                diskon: diskonPerItem,
                nama_produk: p.nama_produk,
                harga_jual: hargaJual,
                harga_beli: hargaBeli,
                laba: labaPerItem,
                subtotal: subtotal,
                stok_sebelum: Number(p.stok),
                stok_sesudah: Number(p.stok) - qty
            });
        }

        const invoice = await this.generateInvoice(toko_id, connection);
        // Status ditentukan server, bukan client.
        const status = bayarNum >= totalTransaksi ? 'Lunas' : 'Belum Lunas';
        const kembali = Math.max(0, bayarNum - totalTransaksi);

        // 5. Simpan ke Tabel Transaksi
        const [resT] = await connection.query(
            `INSERT INTO transaksi 
            (Invoice, Total, kembali, Member, Metode, Kasir, Status, total_laba, total_diskon, toko_id, member_id, user_id) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [invoice, totalTransaksi, kembali, namaMember, metode || null, namaKasir, status, totalLabaTransaksi, totalDiskonTransaksi, toko_id, member_id || null, user_id]
        );

        // 6. Simpan Detail & Update Stok
        for (const pi of preparedItems) {
            await connection.query(
                `INSERT INTO detail_transaksi 
                (transaksi_id, produk_id, Nama_produk, Harga_Jual, Harga_beli, Laba, Diskon, Quantity, Subtotal) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [resT.insertId, pi.produk_id, pi.nama_produk, pi.harga_jual, pi.harga_beli, pi.laba, pi.diskon, pi.qty, pi.subtotal]
            );

            // Update stok atomik: gagal jika stok sudah tidak mencukupi
            const [stokResult] = await connection.query(
                'UPDATE produk SET stok = stok - ? WHERE id = ? AND toko_id = ? AND stok >= ?',
                [pi.qty, pi.produk_id, toko_id, pi.qty]
            );
            if (stokResult.affectedRows === 0) {
                throw new Error(`Stok ${pi.nama_produk} berubah, silakan ulangi transaksi`);
            }

            const stok_sesudah = pi.stok_sesudah;
            const stok_sebelum = pi.stok_sebelum;

            // Jalankan Query Mutasi Stok
            await connection.query(
                `INSERT INTO mutasi_stok 
                (produk_id, toko_id, quantity, stok_sebelum, stok_sesudah, tipe, sumber, ref_id, harga_beli, harga_jual, created_at) 
                VALUES (?, ?, ?, ?, ?, 'keluar', 'penjualan', ?, ?, ?, NOW())`,
                [
                    pi.produk_id, 
                    toko_id, 
                    pi.qty, 
                    stok_sebelum, 
                    stok_sesudah, 
                    resT.insertId,
                    pi.harga_beli, 
                    pi.harga_jual
                ]
            );
        }
        
        await connection.commit();
        
        // Response dengan data toko
        return { 
            invoice, 
            total: totalTransaksi,
            namaMember, 
            namaKasir,
            kembali,
            nama_toko: namaToko,
            telepon: noTlpToko,
            alamat: alamatToko,
            status,
            // Jangan kirim harga_beli & laba (margin) ke client
            preparedItems: preparedItems.map(
                ({ harga_beli, laba, stok_sebelum, stok_sesudah, ...item }) => item
            )
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}
    // static async getAll() {
    //     // Query Join untuk melihat transaksi beserta detailnya
       
    //     const [detail] = await db.query(`
    //         SELECT td.nama_produk, td.qty, td.harga_satuan 
    //         FROM transaksi_detail td 
    //     `);
    //     return detail;
    // }
static async getTransaksi(page = 1, limit = 10, toko_id = null) {
    const offset = (page - 1) * limit;
    const whereClause = toko_id ? 'WHERE toko_id = ?' : '';
    const filterParams = toko_id ? [toko_id] : [];

    // Ambil data
    const [data] = await db.query(
        `SELECT * FROM transaksi
         ${whereClause}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
        [...filterParams, limit, offset]
    );

    // Hitung total data
    const [[{ total }]] = await db.query(
        `SELECT COUNT(*) AS total FROM transaksi ${whereClause}`,
        filterParams
    );

    return {
        data,
        pagination: {
            total,
            page,
            limit,
            totalPage: Math.ceil(total / limit)
        }
    };
}

static async getById(id) {
    // Ambil data utama transaksi beserta data toko
    const [transaksi] = await db.query(
        `SELECT t.*, tk.nama_toko, tk.telepon, tk.alamat 
         FROM transaksi t
         LEFT JOIN toko tk ON t.toko_id = tk.id
         WHERE t.id = ?`,
        [id]
    );

    // Jika transaksi tidak ditemukan, kembalikan null agar controller bisa menangani
    if (transaksi.length === 0) return null;

    // Ambil semua detail transaksi tanpa batasan (pagination)
    const [detail] = await db.query(
        `SELECT * FROM detail_transaksi WHERE transaksi_id = ?`,
        [id]
    );

    return {
        ...transaksi[0], // Mengambil objek pertama agar tidak berbentuk array di dalam array
        detail
    };
}

static async getByToko(toko_id, date = null, page = 1, limit = 50) {
        const offset = (page - 1) * limit;
        let queryParams = [toko_id];
        let dateFilter = "";

        // Tambahkan filter tanggal jika ada (Format: YYYY-MM-DD)
        if (date) {
            dateFilter = "AND DATE(Tanggal) = ?";
            queryParams.push(date);
        }

        // Query Ambil Data
        const sqlData = `
            SELECT * FROM transaksi 
            WHERE toko_id = ? ${dateFilter}
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?`;
        
        const totalOmset = "SELECT SUM(Total) AS total_omset FROM transaksi WHERE toko_id = ? AND Status = 'Lunas' " + dateFilter;
        const [omsetResult] = await db.query(totalOmset, queryParams);
        const total_omset = omsetResult[0].total_omset || 0;

        const [data] = await db.query(sqlData, [...queryParams, limit, offset]);

        // Query Hitung Total untuk Pagination
        const sqlCount = `
            SELECT COUNT(*) AS total 
            FROM transaksi 
            WHERE toko_id = ? ${dateFilter}`;
        
        const [[{ total }]] = await db.query(sqlCount, queryParams);

        return {
            data,
            total_omset,
            pagination: {
                total,
                page: parseInt(page),
                limit: parseInt(limit),
                totalPage: Math.ceil(total / limit)
            }
        };
    }

    static async cancel(transaksiId, data = {}) {
        const connection = await db.getConnection();
        await connection.beginTransaction();

        try {
            // 1. Lock transaksi agar dua cancel bersamaan tidak double-restore
            const [transaksi] = await connection.query(
                'SELECT Status, toko_id FROM transaksi WHERE id = ? FOR UPDATE',
                [transaksiId]
            );

            if (!transaksi[0]) throw new Error("Transaksi tidak ditemukan");
            if (transaksi[0].Status === 'Cancel') throw new Error("Transaksi sudah dibatalkan sebelumnya");

            const toko_id = transaksi[0].toko_id;

            // 2. Ambil detail, urutkan untuk urutan lock yang konsisten
            const [details] = await connection.query(
                'SELECT produk_id, Quantity, Harga_Beli, Harga_Jual FROM detail_transaksi WHERE transaksi_id = ? ORDER BY produk_id',
                [transaksiId]
            );

            // 3. Kembalikan stok & catat mutasi
            for (const item of details) {
                const qty = Number(item.Quantity);

                const [produk] = await connection.query(
                    'SELECT stok FROM produk WHERE id = ? AND toko_id = ? FOR UPDATE',
                    [item.produk_id, toko_id]
                );
                if (!produk[0]) throw new Error(`Produk ID ${item.produk_id} tidak ditemukan di toko ini`);

                const stok_sebelum = Number(produk[0].stok);
                const stok_sesudah = stok_sebelum + qty;

                await connection.query(
                    'UPDATE produk SET stok = stok + ? WHERE id = ? AND toko_id = ?',
                    [qty, item.produk_id, toko_id]
                );

                await connection.query(
                    `INSERT INTO mutasi_stok
                    (produk_id, toko_id, quantity, stok_sebelum, stok_sesudah, tipe, sumber, ref_id, harga_beli, harga_jual, created_at)
                    VALUES (?, ?, ?, ?, ?, 'masuk', 'cancel_penjualan', ?, ?, ?, NOW())`,
                    [item.produk_id, toko_id, qty, stok_sebelum, stok_sesudah, transaksiId, item.Harga_Beli, item.Harga_Jual]
                );
            }

            // 4. Ubah status transaksi menjadi 'Cancel'
            await connection.query(
                'UPDATE transaksi SET Status = ? WHERE id = ?',
                ['Cancel', transaksiId]
            );

            await connection.commit();
            return { message: "Transaksi berhasil dibatalkan dan stok telah dikembalikan" };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }
}

module.exports = Transaksi;