# SuaraEtiket

## 1. Pengenalan Aplikasi

**SuaraEtiket** adalah platform inovatif berbasis web untuk penerbitan etiket obat farmasi yang dilengkapi dengan pemutaran audio multi-bahasa (**Bahasa Indonesia, Jawa, Sunda, dan Madura**). Aplikasi ini dirancang khusus untuk membantu pasien lansia, penyandang tunanetra, serta pembaca pemula agar dapat memahami aturan minum obat secara mandiri dan akurat.

### Fitur Utama
- **Verifikasi Audio Ganda:** Apoteker wajib mendengarkan audio aturan pakai sebelum mencetak stiker QR untuk memastikan tidak ada kesalahan dosis atau instruksi.
- **Dukungan 4 Bahasa Daerah:** Naskah dan klip audio tersedia dalam Bahasa Indonesia, Jawa, Sunda, dan Madura.
- **Cadangan Suara Perangkat (Web Speech API):** Jika file MP3 belum tersedia atau kuota TTS habis, aplikasi secara otomatis mengaktifkan pembacaan suara berbasis perangkat secara gratis.
- **Stiker Thermal 50×30 mm:** Cetak stiker QR berukuran pas untuk printer thermal apotek, memuat informasi esensial tanpa menyandikan data pribadi atau NIK pasien (menjaga privasi penuh).
- **Dashboard Beranda & Monitoring:** Grafik kemajuan pembuatan QR, obat, dan aturan pakai dengan rekapitulasi kelengkapan audio dan log aktivitas.
- **Portal Administrator:** Halaman khusus admin untuk pemeliharaan sistem (*maintenance*) dan rekapitulasi laporan platform.

---

## 2. Tutorial Cara Konfigurasi

Ikuti langkah-langkah berikut untuk menyiapkan dan mengonfigurasi SuaraEtiket di lingkungan lokal atau server produksi (Vercel / Cloudflare Pages):

### Langkah A: Persiapan Repositori & Dependensi
1. Pastikan Anda telah menginstal **Node.js (v20+ disarankan)**.
2. Unduh atau clone repositori ini ke komputer Anda.
3. Jalankan perintah instalasi di terminal:
   ```bash
   npm install
   ```

### Langkah B: Konfigurasi Database Supabase
1. Buat proyek baru di [Supabase](https://supabase.com).
2. Buka menu **SQL Editor** di dashboard Supabase Anda.
3. Salin dan jalankan isi file `supabase/schema.sql` untuk membuat tabel `faskes`, `obat`, `aturan_pakai`, `etiket`, `notifikasi`, dan `pharmacist_profiles` beserta kebijakan RLS (Row Level Security).
4. Buat akun apoteker pertama di menu **Authentication → Users** (atau gunakan halaman Daftar di aplikasi).
5. Untuk akun Administrator, daftarkan atau tetapkan akun dengan email **`admin@suaraetiket.id`** (atau atur peran `peran = 'admin'` pada tabel profil).

### Langkah C: Konfigurasi Variabel Lingkungan (`.env.local`)
1. Buat file `.env.local` di akar direktori proyek (berdasarkan `.env.example`).
2. Masukkan URL proyek dan Anon Key dari dashboard Supabase Anda:
   ```env
   VITE_SUPABASE_URL=https://PROYEK-ANDA.supabase.co
   VITE_SUPABASE_ANON_KEY=ISI_ANON_KEY_PUBLIK_ANDA
   ```

### Langkah D: Menjalankan Server Pengembangan Lokal
Jalankan server lokal untuk mulai menggunakan atau menguji aplikasi:
```bash
npm run dev
```
Buka browser di `http://localhost:3000`.

### Langkah E: Perintah Build & Produksi
Untuk melakukan pemeriksaan tipe TypeScript dan membuat bundel produksi ke folder `dist/`:
```bash
npm run lint
npm run build
```
