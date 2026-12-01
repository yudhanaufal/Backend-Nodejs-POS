# Dokumentasi API POS — untuk Mobile

Dokumen ini adalah referensi lengkap seluruh endpoint backend POS setelah **Fase 1 (keamanan)** dan **Fase 2 (integritas data)**.

- **Base URL lokal:** `http://localhost:3155`
- **Base URL production:** `https://<domain-anda>` (sesuaikan)
- **Format:** JSON (`application/json`), kecuali upload memakai `multipart/form-data`
- **Versi dokumen:** 2.0

---

## 1. Ringkasan Perubahan Endpoint (Fase 1–2)

Perubahan berikut **breaking** untuk client lama:

| Area | Perubahan |
|---|---|
| **Semua `/api/*`** | Wajib header `Authorization: Bearer <token>`. Hanya `POST /api/auth/login` yang publik. |
| Login | Dibatasi 10 percobaan gagal / 15 menit (HTTP 429). Token berlaku **12 jam**. |
| Role | Ditambahkan pembatasan role: user management, laporan, pembelian, tulis produk/toko, approval return, cancel transaksi. |
| Transaksi | `user_id` & `toko_id` diambil dari token (body diabaikan/dipaksa). `status` ditentukan server (`Lunas`/`Belum Lunas`). Response tidak lagi memuat `harga_beli`/laba. Cancel hanya admin/owner. |
| Return | `users_id` dari token, status baru **selalu `pending`** (input `status` diabaikan). Approval hanya admin/owner dan `admin_id` diambil dari token. `approve` **menambah** stok, reversal **mengurangi** stok. Edit pending memakai harga dari DB. Tanggal menerima `YYYY-MM-DD` atau `DD-MM-YYYY`. |
| Pembelian | Hanya `admin`/`owner`/`gudang`. `users_id` dari token; `toko_id` dari token untuk non-admin. `harga_beli` client **tidak menimpa** harga katalog untuk produk terdaftar. Produk tak dikenal → 400. |
| Stok opname | Identitas dari token. Hanya status `draft`/`pending` yang bisa diubah; delete hanya `draft`. Stok diterapkan sebagai selisih. |
| Absensi | Wajib upload **foto**. `user_id` non-admin dipaksa ke user token. Tanggal ISO dinormalisasi ke `DD-MM-YYYY`. |
| User | Admin/owner mengelola user. Ganti password sendiri wajib `current_password`. Admin tidak bisa memodifikasi user `owner`. |
| Upload | Hanya gambar `jpeg/jpg/png/gif/webp`, maks **5MB**. `/uploads` hanya menyajikan ekstensi gambar. |
| Error | Detail SQL/internal tidak lagi dikirim ke client. Validasi menghasilkan 400 dengan daftar `errors`. |

---

## 2. Autentikasi

### 2.1 Login

`POST /api/auth/login` — **publik**

**Body:**
```json
{
  "username": "Yoga",
  "password": "rahasia"
}
```

**Respons 200:**
```json
{
  "success": true,
  "message": "Login berhasil",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "id": 5,
      "username": "Yoga",
      "nama_lengkap": "Yoga",
      "email": "yoga@example.com",
      "telepon": "081234567890",
      "role": "admin",
      "is_active": 1,
      "toko_id": 8,
      "group_id": null,
      "created_at": "2026-01-01T00:00:00.000Z",
      "nama_toko": "DYA FROZEN",
      "toko_alamat": "Ambarawa"
    }
  }
}
```

**Error:**
- `400` — username/password kosong (`Validasi input gagal` + `errors[]`)
- `401` — username atau password salah
- `403` — akun tidak aktif
- `429` — terlalu banyak percobaan login

### 2.2 Profil

`GET /api/auth/profile` — semua role terautentikasi

**Respons 200:**
```json
{ "success": true, "data": { "id": 5, "username": "Yoga", "role": "admin", "...": "..." } }
```

### 2.3 Cara memakai token

```http
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

- Token berlaku **12 jam** (`JWT_EXPIRES_IN`, bisa diubah server).
- `401` → token tidak ada / tidak valid / kedaluwarsa / user dihapus.
- `403` → akun nonaktif, role tidak berwenang, atau akses lintas toko.
- Client sebaiknya menyimpan token di secure storage dan mengarahkan ke halaman login saat menerima `401`.

### 2.4 Role

| Role | Deskripsi |
|---|---|
| `owner` | Akses penuh, lintas toko |
| `admin` | Operasional toko; bila `toko_id` terisi hanya untuk toko tersebut |
| `kasir` | Transaksi, member, absensi, setoran, operasional |
| `gudang` | Produk, pembelian, stok opname |

**Matriks akses khusus:**

| Area | Role |
|---|---|
| `GET /api/users/*` (kecuali profil sendiri), `POST/PUT/DELETE user` | `admin`, `owner` |
| `POST/PUT/DELETE /api/toko` | `admin`, `owner` |
| Tulis produk & stok (`POST/PUT/PATCH`, upload/hapus gambar) | `admin`, `owner`, `gudang` |
| `DELETE /api/produk/:id` | `admin`, `owner` |
| Seluruh `/api/laporan/*` | `admin`, `owner` |
| Seluruh `/api/pembelian/*` | `admin`, `owner`, `gudang` |
| `PATCH /api/return/:id/status` | `admin`, `owner` |
| `PATCH /api/transaksi/cancel/:id` | `admin`, `owner` |
| Sisanya | Semua role terautentikasi |

> Endpoint baca tertentu juga dibatasi per toko berdasarkan `toko_id` di token (transaksi, return, absensi, stok opname). `owner` tidak dibatasi.

---

## 3. Konvensi Umum

### 3.1 Header

| Header | Wajib | Keterangan |
|---|---|---|
| `Authorization: Bearer <token>` | Ya (kecuali login) | |
| `Content-Type: application/json` | JSON body | |
| `Content-Type: multipart/form-data` | Upload file | Jangan set manual boundary |

### 3.2 Bentuk response

Sebagian besar endpoint:
```json
{
  "success": true,
  "message": "Data berhasil diambil",
  "data": {},
  "pagination": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }
}
```

Error:
```json
{ "success": false, "message": "Pesan error" }
```

Error validasi (login, user, transaksi, pembelian, return):
```json
{
  "success": false,
  "message": "Validasi input gagal",
  "errors": [{ "field": "items.0.qty", "message": "Too small: expected number to be >0" }]
}
```

**Pengecualian bentuk response yang harus ditangani di mobile:**

| Endpoint | Bentuk |
|---|---|
| `/*` transaksi create & cancel | `{ "status": "Success" / "Error", "message": ..., "data"?: ... }` |
| `GET /api/transaksi` | Langsung `{ "data": [...], "pagination": {...} }` (tanpa `success`) |
| `GET /api/transaksi/:id` | `{ "message": ..., "data": {...} }` |
| `GET /api/transaksi/toko/:id` | `{ "status": "success", "message", "data", "total_omset", "pagination" }` |
| `POST/GET /api/absensi` | `{ "message": ..., "data": ... }` (tanpa `success`) |
| `GET /api/laporan/inout/:toko_id` | `{ "status": true/false, "message", "data" }` |
| Laporan lainnya | Flat: `{ "success": true, "rekap"?: ..., "data": ... }` |
| `GET /api/sales*` | `{ "success": true, "data": ... }` |
| Export laporan | Binary `.xlsx` |

### 3.3 Status HTTP

| Kode | Arti |
|---|---|
| 200 | Sukses |
| 201 | Berhasil dibuat |
| 400 | Validasi / aturan bisnis gagal |
| 401 | Token tidak ada / tidak valid / kedaluwarsa |
| 403 | Role tidak berwenang / akun nonaktif / beda toko |
| 404 | Data tidak ditemukan |
| 409 | Duplikat (username, telepon member, setoran hari sama) |
| 429 | Rate limit (login/API) |
| 500 | Kesalahan server (detail tidak diekspos) |

### 3.4 Pagination — perhatikan nama key

| Modul | Key |
|---|---|
| Produk, Toko, Users, Member, Setoran, Operasional, Return, Pembelian | `pagination.totalPages` |
| Transaksi (`GET /api/transaksi`, `GET /api/transaksi/toko/:id`) | `pagination.totalPage` |
| Stok opname (`GET /api/stok_opname`) | `pagination.total_page` |
| Stok opname (`GET /api/stok_opname/toko/:id`) | `pagination.total_pages`, `has_next`, `has_prev` |

Umumnya query: `?page=1&limit=10`. Default limit berbeda per modul (produk 500/600, member 200, lainnya 10–50) — **selalu kirim `page` & `limit` eksplisit** untuk mobile.

### 3.5 Tipe data & parsing di mobile

- **Uang** (`harga_beli`, `harga_jual`, `total`, `cash`, `transfer`, `subtotal`, `nilai_stok`) dikembalikan MySQL sebagai **string desimal**, mis. `"10000.00"`. Gunakan `parseFloat`/`decimal`.
- **Tanggal** dikembalikan ISO string (`"2026-12-01T00:00:00.000Z"`).
- **Boolean** `is_active` berupa `0`/`1`.
- **ID** berupa number.
- Kolom `gambar`/`foto` berisi **nama file**, bukan URL. Bentuk URL:
  - Produk: `<BASE_URL>/uploads/produk/<gambar>`
  - Absensi: `<BASE_URL>/uploads/absensi/<foto>`

### 3.6 Format tanggal per modul

| Modul | Format input |
|---|---|
| Umum (produk mutasi, laporan, setoran, operasional, pembelian) | `YYYY-MM-DD` |
| Transaksi (`tanggal` filter) | `YYYY-MM-DD` |
| Return (`tanggal` create/update) | `YYYY-MM-DD` atau `DD-MM-YYYY` |
| Absensi (`tanggal` create) | `YYYY-MM-DD` atau `DD-MM-YYYY`; **response** `DD-MM-YYYY` |
| Absensi filter (`start_date`, `end_date`) | `YYYY-MM-DD` |

### 3.7 Upload

- Field produk: **`gambar`**; field absensi: **`foto`**.
- Tipe: `image/jpeg`, `image/jpg`, `image/png`, `image/gif`, `image/webp`.
- Maks **5MB**.
- File non-gambar ditolak `400`.

---

## 4. Ringkasan Endpoint

### Auth — `/api/auth`

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| POST | `/login` | Publik | Login, dapat token |
| GET | `/profile` | Semua | Profil user dari token |

### Toko — `/api/toko`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| GET | `/` | Semua | `page`, `limit` |
| GET | `/search` | Semua | `q` (wajib) |
| GET | `/group/:groupId` | Semua | — |
| GET | `/:id` | Semua | — |
| POST | `/` | admin, owner | `nama_toko`, `alamat` wajib; `pemilik`, `telepon`, `email` opsional |
| PUT | `/:id` | admin, owner | sama + `group_toko` |
| DELETE | `/:id` | admin, owner | — |

> `GET /api/toko/group` tanpa `groupId` tidak valid; gunakan `/api/toko/group/:groupId`.

### Produk — `/api/produk`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| GET | `/` | Semua | `page`, `limit`, `toko_id`, `search` |
| GET | `/search/all` | Semua | `q` (wajib), `toko_id` opsional |
| GET | `/inventory/low-stock` | Semua | `toko_id` (opsional), `threshold` (default 10) |
| GET | `/toko/:toko_id` | Semua | `page`, `limit` |
| GET | `/:id` | Semua | — |
| POST | `/` | admin, owner, gudang | **multipart**: `nama_produk`, `barcode`, `harga_beli`, `harga_jual`, `toko_id` wajib; `stok`, file `gambar` opsional |
| PUT | `/:id` | admin, owner, gudang | **multipart** sama + `hapus_gambar="true"` untuk menghapus gambar |
| POST | `/:id/upload` | admin, owner, gudang | **multipart**: file `gambar` wajib |
| DELETE | `/:id/gambar` | admin, owner, gudang | — |
| PATCH | `/:id/stok` | admin, owner, gudang | JSON: `{ "stok": 10 }` **atau** `{ "action": "tambah"\|"kurangi", "quantity": 2 }` |
| DELETE | `/:id` | admin, owner | Soft delete |
| GET | `/:produk_id/mutasi` | Semua | `start_date`, `end_date` opsional |

### User — `/api/users`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| GET | `/` | admin, owner | `page`, `limit`, `toko_id` |
| GET | `/toko/:toko_id` | admin, owner | `page`, `limit` |
| GET | `/:id` | Self atau admin/owner | — |
| POST | `/` | admin, owner | `username`, `password` (min 6), `nama_lengkap`; `email`, `telepon`, `role`, `toko_id` opsional |
| PUT | `/:id` | Self terbatas / admin/owner | field parsial; lihat detail |
| PUT | `/:id/password` | Self / admin/owner | `current_password` (wajib untuk self), `new_password` atau `password` |
| DELETE | `/:id` | admin, owner | Tidak bisa diri sendiri; admin tidak bisa hapus owner |

### Member — `/api/member`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| GET | `/` | Semua | `page`, `limit`, `toko_id`, `search` |
| GET | `/:id` | Semua | — |
| GET | `/toko/:toko_id` | Semua | `page`, `limit` |
| GET | `/telepon/:no_tlp` | Semua | `toko_id` opsional |
| GET | `/stats/:toko_id` | Semua | — |
| GET | `/search/all` | Semua | `q` (wajib), `toko_id` opsional |
| POST | `/` | Semua | `nama_member`, `no_tlp` (10–15 digit), `toko_id`; `alamat` opsional |
| PUT | `/:id` | Semua | `nama_member`, `no_tlp`, `toko_id`; `alamat`, `sales_id` opsional |
| DELETE | `/:id` | Semua | Soft delete |

### Transaksi — `/api/transaksi`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| POST | `/` | Semua | `items[]`, `bayar` wajib; `member_id`, `metode` opsional |
| GET | `/` | Semua (scoped toko) | `page`, `limit` |
| GET | `/:id` | Semua (scoped toko) | — |
| PATCH | `/cancel/:id` | admin, owner | `{ "alasan": "..." }` opsional |
| GET | `/toko/:id` | Semua (scoped toko) | `tanggal`, `page`, `limit` |

### Sales — `/api/sales`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| POST | `/` | Semua | `nama_sales`, `no_tlp`, `alamat` |
| GET | `/` | Semua | — |
| GET | `/all` | Semua | `start_date`, `end_date` |
| GET | `/:id` | Semua | `start_date`, `end_date` |
| GET | `/toko/:toko_id/sales/:sales_id` | Semua | `start_date`, `end_date` |

### Pembelian — `/api/pembelian` (admin, owner, gudang)

| Method | Path | Query/Body |
|---|---|---|
| POST | `/` | `pembelian{}`, `detail[]` |
| GET | `/` | — |
| GET | `/:id` | — |
| GET | `/toko/:toko_id` | `page`, `limit`, `status`, `startDate`, `endDate` |
| PUT | `/:pembelianId/detail/:detailId/harga` | `{ "harga_beli": 10000 }` |
| PUT | `/:id/status` | `{ "status": "DRAFT"\|"PROSES"\|"SELESAI"\|"BATAL" }` |
| DELETE | `/pembelian/:id` | — (path lengkap: `/api/pembelian/pembelian/:id`) |
| GET | `/produk/harga` | `produk_id`, `toko_id` |
| GET | `/produk/search` | `keyword`, `toko_id` |
| GET | `/toko` | — |
| GET | `/toko/:toko_id/statistik` | `periode` = `day`\|`week`\|`month` (default `month`) |
| GET | `/health` | — |

### Return — `/api/return`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| GET | `/` | Semua (scoped toko) | `page`, `limit`, `toko_id`, `status`, `start_date`, `end_date`, `users_id` |
| GET | `/:id` | Semua | — |
| GET | `/toko/:toko_id` | Semua | `page`, `limit`, `status`, `start_date`, `end_date` |
| GET | `/status/:status` | Semua | `toko_id` (wajib), `page`, `limit` |
| GET | `/produk/:produk_id` | Semua | `toko_id` (opsional), `page`, `limit` |
| GET | `/summary/:toko_id` | Semua | `start_date`, `end_date` (wajib) |
| POST | `/` | Semua | `tanggal`, `details[]`; `toko_id`, `keterangan` opsional |
| PUT | `/:id` | Semua | `tanggal`, `details[]`, `keterangan` opsional (hanya pending) |
| PATCH | `/:id/status` | admin, owner | `{ "status": "pending"\|"approved"\|"rejected"\|"completed" }` |
| DELETE | `/:id` | Semua | Hanya status pending |
| GET | `/:id/approval-info` | Semua | — |

### Setoran — `/api/setoran`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| GET | `/` | Semua | `page`, `limit`, `toko_id`, `users_id`, `start_date`, `end_date`, `tanggal` |
| GET | `/:id` | Semua | — |
| GET | `/toko/:toko_id` | Semua | `page`, `limit`, `start_date`, `end_date`, `users_id` |
| GET | `/user/:user_id` | Semua | `page`, `limit`, `start_date`, `end_date`, `toko_id` |
| GET | `/tanggal/:tanggal` | Semua | `toko_id` |
| GET | `/summary/:toko_id` | Semua | `start_date`, `end_date` |
| GET | `/daily-summary/:toko_id/:tanggal` | Semua | — |
| GET | `/monthly-summary/:toko_id/:year/:month` | Semua | — |
| GET | `/top-users/:toko_id` | Semua | `limit`, `start_date`, `end_date` |
| POST | `/` | Semua | `cash`, `transfer`, `tanggal`, `total`, `toko_id`, `users_id`; `keterangan` opsional |
| PUT | `/:id` | Semua | Field sama dengan POST |
| DELETE | `/:id` | Semua | — |

> Aturan setoran: `total` **harus** sama dengan `cash + transfer`, tidak boleh negatif, dan satu user hanya boleh satu setoran per tanggal.

### Operasional — `/api/operasional`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| GET | `/` | Semua | `page`, `limit`, `toko_id`, `users_id`, `start_date`, `end_date` |
| GET | `/:id` | Semua | — |
| GET | `/toko/:toko_id` | Semua | `page`, `limit`, `start_date`, `end_date`, `users_id` |
| GET | `/tanggal/:tanggal` | Semua | `toko_id` |
| GET | `/summary/:toko_id` | Semua | `start_date`, `end_date` |
| GET | `/daily-summary/:toko_id/:tanggal` | Semua | — |
| GET | `/monthly-summary/:toko_id/:year/:month` | Semua | — |
| GET | `/statistik/jenis-pengeluaran/:toko_id` | Semua | `start_date`, `end_date` |
| POST | `/` | Semua | `tanggal`, `total`, `toko_id`, `users_id`, `details[]`; `keterangan` opsional |
| PUT | `/:id` | Semua | Field sama dengan POST |
| DELETE | `/:id` | Semua | — |

> `total` harus sama dengan jumlah `quantity × harga` dari seluruh `details`.

### Stok Opname — `/api/stok_opname`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| POST | `/` | Semua | `tanggal`, `jenis`, `produk_list[]` (array of produk_id); `toko_id` opsional |
| GET | `/` | Semua | `page`, `limit`, `toko_id`, `status`, `tanggal_dari`, `tanggal_sampai` |
| GET | `/:id` | Semua | — |
| GET | `/toko/:toko_id` | Semua | `page`, `limit` |
| PUT | `/details/:id` | Semua (scoped toko) | `{ "stok_asli": 20 }` |
| PUT | `/:stok_opname_id/batch-update` | Semua (scoped toko) | `{ "updates": [{ "detail_id": 1, "stok_asli": 20 }] }` |
| POST | `/:stok_opname_id/products` | Semua | `{ "produk_id": 497 }` |
| DELETE | `/details/:id` | Semua | — |
| DELETE | `/:id` | Semua (scoped toko) | Hanya status `draft` |

### Absensi — `/api/absensi`

| Method | Path | Akses | Query/Body |
|---|---|---|---|
| POST | `/` | Semua | **multipart**: `jenis`, `tanggal`, file **`foto`** wajib; `user_id`, `toko_id` opsional |
| GET | `/` | Semua (scoped toko) | `toko_id` |
| GET | `/toko/:toko_id` | Semua | `start_date`, `end_date` (wajib) |
| GET | `/:user_id` | Self atau admin/owner | `start_date`, `end_date` (default 1 bulan terakhir) |

### Laporan — `/api/laporan` (admin, owner)

| Method | Path | Query | Response |
|---|---|---|---|
| GET | `/nilai-stok/:toko_id` | — | `{success, toko_id, total_nilai_stok, data}` |
| GET | `/nilai-stok/:toko_id/tanggal` | `tanggal` | `{success, toko_id, tanggal, total_nilai_stok, data}` |
| GET | `/produk-terlaris/:toko_id` | `start_date`, `end_date` | `{success, toko_id, start_date, end_date, data}` |
| GET | `/transaksi/:toko_id` | `start`, `end` | `{success, message, rekap, data}` |
| GET | `/detail/:transaksi_id` | — | `{success, transaksi_id, data}` |
| GET | `/pelanggan/:toko_id` | `start`, `end` | `{success, message, rekap, data}` |
| GET | `/pelanggan/:member_id/produk` | `start`, `end` | `{success, member_id, produk}` |
| GET | `/setoran/:toko_id` | `start`, `end` | `{success, message, rekap, data}` |
| GET | `/operasional/:toko_id` | `start`, `end` | `{success, message, rekap, data}` |
| GET | `/inout/:toko_id` | `start_date`, `end_date` (maks 30 hari) | `{status:true, message, data}` |
| GET | `/laporantoko/` | `start_date`, `end_date`, `group_toko` | `{success, message, rekap, data}` (nilai rupiah terformat) |
| GET | `/laporantoko/:toko_id/detail` | `start_date`, `end_date` | `{success, message, rekap, data}` |
| GET | `/nota/:member_id` | `start_date`, `end_date` | `{success, message, data}` |

**Export Excel** (response binary `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment`):

| Method | Path | Query |
|---|---|---|
| GET | `/export/nilai-stok/:toko_id` | — |
| GET | `/export/nilai-stok-tanggal/:toko_id` | `tanggal` |
| GET | `/export/produk-terlaris/:toko_id` | `start_date`, `end_date` |
| GET | `/export/transaksi/:toko_id` | `start`, `end` |
| GET | `/export/pelanggan/:toko_id` | `start`, `end` |
| GET | `/export/setoran/:toko_id` | `start`, `end` |
| GET | `/export/operasional/:toko_id` | `start`, `end` |

Untuk export di mobile, gunakan request binary (bukan JSON) lalu simpan/unduh file.

---

## 5. Detail Endpoint Penting

### 5.1 Transaksi — buat penjualan

`POST /api/transaksi` — semua role terautentikasi

**Body:**
```json
{
  "items": [
    { "produk_id": 497, "qty": 2, "diskon": 0 },
    { "produk_id": 499, "qty": 1 }
  ],
  "member_id": 12,
  "bayar": 25000,
  "metode": "cash",
  "toko_id": 8
}
```

- `user_id` **tidak perlu** dikirim (diambil dari token).
- `toko_id` opsional; jika token punya `toko_id`, nilai itu yang dipakai untuk kasir.
- `status` tidak perlu dikirim (server menghitung `Lunas`/`Belum Lunas`).
- `qty` harus integer > 0, `diskon` ≥ 0 dan ≤ harga jual.

**Respons 201:**
```json
{
  "status": "Success",
  "message": "Transaksi berhasil dan stok telah diperbarui",
  "data": {
    "invoice": "INV/T8/20261201/001",
    "total": 24000,
    "kembali": 1000,
    "status": "Lunas",
    "namaMember": "Budi",
    "namaKasir": "Yoga",
    "nama_toko": "DYA FROZEN",
    "telepon": "0812...",
    "alamat": "Ambarawa",
    "preparedItems": [
      { "produk_id": 497, "qty": 2, "diskon": 0, "nama_produk": "ABAH NAGET", "harga_jual": 10000, "subtotal": 20000 }
    ]
  }
}
```

**Error bisnis (400)** contoh: `"Stok ABAH NAGET tidak mencukupi"`, `"Diskon melebihi harga jual untuk ..."`.

### 5.2 Return — buat & approve

`POST /api/return` — semua role. `users_id` diambil dari token; `status` selalu `pending`.

```json
{
  "tanggal": "2026-12-01",
  "toko_id": 8,
  "keterangan": "Barang rusak",
  "details": [
    { "produk_id": 497, "quantity": 2, "alasan_return": "kemasan rusak" }
  ]
}
```

`PATCH /api/return/:id/status` — admin/owner:

```json
{ "status": "approved" }
```

- `approved` dari status non-approved → **stok bertambah**.
- `rejected`/`pending` dari `approved` → **stok berkurang**.
- `admin_id` tidak perlu dikirim; diambil dari token.
- Stok tidak boleh menjadi negatif saat reversal.

### 5.3 Pembelian — buat pembelian

`POST /api/pembelian` — admin/owner/gudang

```json
{
  "pembelian": { "toko_id": 8, "users_id": 5 },
  "detail": [
    { "produk_id": 497, "quantity": 10 },
    { "nama_produk": "Produk Baru", "quantity": 3, "harga_beli": 5000 }
  ]
}
```

- `users_id` diambil dari token; `toko_id` dari token untuk non-admin.
- Untuk `produk_id` yang terdaftar, `harga_beli` dari client **diabaikan** (memakai harga katalog) dan stok bertambah.
- Detail tanpa `produk_id` hanya tercatat di detail pembelian (tidak membuat produk/stok baru).
- `produk_id` yang tidak ada di toko → `400`.
- Status valid saat update: `DRAFT`, `PROSES`, `SELESAI`, `BATAL`. `BATAL` mengembalikan stok.

### 5.4 Produk — create / update / gambar

`POST /api/produk` dan `PUT /api/produk/:id` memakai **multipart/form-data**:

| Field | Tipe | Wajib |
|---|---|---|
| `nama_produk` | text | Ya |
| `barcode` | text | Ya |
| `harga_beli` | number | Ya |
| `harga_jual` | number | Ya |
| `toko_id` | number | Ya |
| `stok` | number | Opsional (default 0) |
| `gambar` | file | Opsional |
| `hapus_gambar` | `"true"` | Opsional (PUT) |

`PATCH /api/produk/:id/stok` memakai JSON:
```json
{ "stok": 50 }
```
atau
```json
{ "action": "kurangi", "quantity": 5 }
```

### 5.5 Absensi — upload

`POST /api/absensi` memakai **multipart/form-data**:

| Field | Tipe | Wajib |
|---|---|---|
| `jenis` | text | Ya (`masuk`, `pulang`, dst.) |
| `tanggal` | text | Ya (`YYYY-MM-DD` atau `DD-MM-YYYY`) |
| `foto` | file gambar | **Ya** |
| `user_id` | number | Opsional (diabaikan untuk non-admin) |
| `toko_id` | number | Opsional (fallback token) |

**Respons 201:**
```json
{
  "message": "Absensi created successfully",
  "data": { "fieldCount": 0, "affectedRows": 1, "insertId": 23, "info": "", "...": "..." }
}
```
Gunakan `data.insertId` sebagai ID absensi baru.

### 5.6 User — update & ganti password

- Self-service `PUT /api/users/:id`: hanya boleh mengubah `nama_lengkap`, `email`, `telepon`, `username`. Perubahan `role`, `is_active`, `toko_id`, `group_id` hanya admin/owner.
- Mengganti password sendiri (baik lewat `PUT /:id` dengan `new_password` maupun `PUT /:id/password`) **wajib** menyertakan `current_password`.
- Admin/owner boleh mereset password user lain tanpa `current_password`.
- Admin (bukan owner) tidak dapat mengubah/menghapus user `owner`; hanya owner yang bisa membuat user `owner`.

---

## 6. Contoh Request Mobile

### Login
```http
POST /api/auth/login
Content-Type: application/json

{"username":"Yoga","password":"rahasia"}
```

### Ambil produk toko
```http
GET /api/produk?toko_id=8&page=1&limit=50&search=naget
Authorization: Bearer <token>
```

### Checkout

```http
POST /api/transaksi
Authorization: Bearer <token>
Content-Type: application/json

{
  "items": [{ "produk_id": 497, "qty": 2, "diskon": 0 }],
  "bayar": 20000,
  "metode": "cash",
  "toko_id": 8
}
```

### Upload gambar produk (multipart)
```
POST /api/produk/497/upload
Authorization: Bearer <token>
Content-Type: multipart/form-data

gambar: <file>
```

### Ambil gambar produk
```
GET <BASE_URL>/uploads/produk/<nilai field gambar>
```
Tidak memerlukan token; hanya file gambar yang dilayani.

---

## 7. Catatan & Batasan yang Diketahui

- Bentuk response belum sepenuhnya seragam (lihat §3.2). Mobile disarankan memiliki adapter per modul.
- Nama key pagination berbeda (lihat §3.4).
- `DELETE /api/pembelian/pembelian/:id` memiliki segmen `pembelian` ganda (perilaku route saat ini).
- `GET /api/toko/group` tanpa `groupId` tidak valid; gunakan `/api/toko/group/:groupId`.
- `GET /api/pembelian/:id` mengembalikan daftar detail pembelian (bukan header + detail).
- Endpoint `PUT /api/sales/:id` ada di controller tetapi **belum terdaftar** di router.
- Endpoint AI (`/api/ai/*`) dinonaktifkan.
- Rate limit umum: 1000 request / 15 menit per IP; login: 10 kegagalan / 15 menit.
- `CORS_ORIGINS` hanya relevan untuk web; aplikasi mobile native tidak mengirim `Origin`.
