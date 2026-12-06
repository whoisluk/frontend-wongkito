# Perubahan Frontend: Search Bar dan Filter Kategori

Perubahan ini hanya untuk folder **`web-dashboard-wongkito`** (frontend). Backend tidak diubah.

## Ringkasan

| # | Masalah sebelumnya | Perbaikan |
|---|---|---|
| 1 | Search bar di header (kiri atas) tidak berfungsi sama sekali, di akun karyawan maupun owner | Sekarang menyaring daftar di halaman yang sedang dibuka |
| 2 | Chip kategori di Kasir POS terpotong dan tidak bisa digeser dengan jelas | Ditambah tombol panah kiri dan kanan |
| 3 | Search bar tidak punya fungsi di halaman tanpa daftar (Dashboard, Absensi, Profile) | Ketik lalu tekan Enter untuk membuka halaman Pesanan dengan hasil pencarian |

## 1. Search bar di header

**Penyebab:** kotak pencarian hanya menyimpan teks di state lokal `DashboardLayout` dan tidak terhubung ke halaman mana pun.

**Solusi:** teks pencarian disimpan di `AppContext` sebagai `globalSearch`. Header dan kolom cari tiap halaman memakai state yang sama, jadi keduanya selalu sinkron.

Perilaku:
- Di halaman dengan daftar, daftar langsung tersaring saat mengetik: **Kasir POS, Pesanan, Riwayat, Menu, Stok, Team, Notifikasi**.
- Placeholder menyesuaikan halaman (misalnya "Cari menu..." di POS).
- Ada tombol **X** untuk menghapus teks.
- Teks pencarian **dikosongkan otomatis** saat pindah halaman lewat sidebar.
- Di halaman tanpa daftar (**Dashboard, Absensi, Profile, Pengaturan**): ketik lalu tekan **Enter**. Aplikasi membuka halaman **Pesanan** dengan teks pencarian sudah terisi. Role yang tidak punya akses ke Pesanan diarahkan ke Kasir POS.

Yang dicari di tiap halaman:

| Halaman | Kolom yang dicocokkan |
|---|---|
| Kasir POS, Menu | nama menu, deskripsi |
| Pesanan | nomor order, nama customer, nama item |
| Riwayat | nomor order, nama customer (pencarian dilakukan di server lewat parameter `?q=`) |
| Stok | nama bahan, kategori |
| Team | nama, login ID, telepon, shift, status |
| Notifikasi | judul, deskripsi, label |

## 2. Filter kategori di Kasir POS

- Tombol panah **‹** dan **›** di kiri dan kanan baris kategori.
- Panah menjadi redup saat sudah mentok di sisi itu.
- Menekan sebuah kategori menggulirnya ke tengah, sehingga tulisan seperti "Signature Wong Kito" tidak terpotong.
- Di layar sentuh, baris kategori tetap bisa digeser dengan jari.

## Daftar file yang diubah (9 file)

Semua berada di `web-dashboard-wongkito/src/`.

| File | Perubahan |
|---|---|
| `context/AppContext.tsx` | Tambah `globalSearch`, `setGlobalSearch`, `submitGlobalSearch`, dan reset otomatis saat pindah tab |
| `components/layout/DashboardLayout.tsx` | Search bar header terhubung ke `globalSearch`, tombol X, placeholder per halaman, Enter membuka Pesanan |
| `views/pos/PosView.tsx` | Pakai `globalSearch`, tambah panah geser dan auto-scroll chip kategori |
| `views/orders/OrdersView.tsx` | Pakai `globalSearch` sebagai pengganti state lokal |
| `views/menu/MenuView.tsx` | Sama seperti Orders |
| `views/inventory/InventoryView.tsx` | Sama seperti Orders |
| `views/reports/ReportsView.tsx` | Sinkron dua arah dengan header, tetap membaca `?q=` dari URL |
| `views/team/TeamView.tsx` | Tambah penyaringan berdasarkan teks pencarian |
| `views/notifications/NotificationsView.tsx` | Tambah penyaringan berdasarkan teks pencarian |

## Cara memasang

1. Ekstrak zip. Hasilnya tiga folder: `context`, `components`, `views`.
2. Salin ketiganya ke `web-dashboard-wongkito/src/` dan pilih **Replace / Merge**. Jangan hapus folder lama, karena zip hanya berisi 9 file yang berubah.
3. Jalankan `npx tsc --noEmit` untuk cek error tipe.
4. Jalankan `npm run dev`.

Jika memakai Git, `git status` harus menunjukkan tepat 9 file berubah.

## Cara menguji

1. Login sebagai **karyawan**, buka Kasir POS, lalu klik panah kiri dan kanan di baris kategori.
2. Ketik "nasi" di header. Daftar menu harus menyempit dan kolom cari di dalam halaman ikut terisi.
3. Pindah ke Pesanan lalu Riwayat. Teks pencarian harus terhapus.
4. Buka Dashboard, ketik nomor order atau nama menu, lalu tekan Enter. Halaman Pesanan harus terbuka dengan hasil yang sudah tersaring.
5. Ulangi dengan akun **owner** di Menu, Stok, dan Team.

## Catatan

- Jika hasil pencarian kosong, tabel tampil kosong tanpa pesan. Misalnya mengetik "pesanan" (nama halaman, bukan isi data) tidak menemukan apa pun. Hapus pencarian dengan tombol X. Pesan "Tidak ada hasil" belum ditambahkan.
- Perubahan ini baru dicek sintaksnya. Pengujian tampilan dan `tsc --noEmit` penuh perlu dijalankan di proyek yang sudah memiliki `node_modules`.
- Jika Riwayat dibuka langsung dengan `/reports?q=...`, teks dari URL otomatis diisi ke search bar header.
