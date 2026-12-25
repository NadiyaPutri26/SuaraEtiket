# SuaraEtiket

Aplikasi web manajemen etiket obat audio untuk pasien tunanetra, lansia, dan pembaca pemula. Dibangun dengan **React + Vite + TypeScript** (hash routing), backend **Supabase (PostgreSQL + RLS + Auth)**, serta **aset audio MP3 statis** tanpa panggilan TTS real-time di server.

> **Isi aturan pakai wajib diverifikasi oleh apoteker.** SuaraEtiket melengkapi etiket aksesibel yang ada dan bukan pengganti etiket Braille.

## Privasi & Keamanan

- Tidak menyimpan nama lengkap, NIK, atau data pribadi pasien pada tabel publik maupun URL kode QR.
- URL kode QR hanya memuat token acak hex (`#/e/{token}`).
- Frontend hanya menggunakan `VITE_SUPABASE_ANON_KEY`. **Jangan pernah** menaruh `service_role` key di frontend.

## Konfigurasi Supabase

1. Buat proyek di Supabase, lalu jalankan isi file `supabase/schema.sql` pada **SQL Editor**.
   Skema aktif memakai tabel `faskes`, `obat`, `aturan_pakai` (`teks_id`, `teks_jv`, `teks_su`, `teks_mad`), dan `etiket` (`token`, `faskes_id`, `obat_id`, `aturan_id`, `bahasa`, `verified_by_pharmacist`, `verified_at`, `dibuat_oleh`, `aktif`).
2. Aktifkan pendaftaran email atau tambahkan akun apoteker di **Authentication → Users**.
3. Salin `.env.example` menjadi `.env.local` dan isi nilainya:

```bash
VITE_SUPABASE_URL=https://PROYEK-ANDA.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

> Bila variabel lingkungan Supabase belum diisi, aplikasi otomatis menyediakan katalog lokal `src/data.json` dan contoh token pasien baca-saja (`demo-01-a1-jv`, `demo-02-a2-su`, `demo-03-a3-mad`).

## Aset Audio MP3 Statis (21 Klip)

Letakkan 21 file MP3 asli hasil pre-generate Meta MMS-TTS (Colab/Kaggle) yang telah diaudit penutur asli dan apoteker di folder berikut:

```text
public/audio/
├── jv/   # 01.mp3, 02.mp3, 03.mp3, A1.mp3, A2.mp3, A3.mp3, A4.mp3
├── su/   # 01.mp3, 02.mp3, 03.mp3, A1.mp3, A2.mp3, A3.mp3, A4.mp3
└── mad/  # 01.mp3, 02.mp3, 03.mp3, A1.mp3, A2.mp3, A3.mp3, A4.mp3
```

Pemutaran audio **tidak pernah autoplay**; selalu dipicu klik tombol **Putar** oleh pengguna dengan urutan `/audio/{bahasa}/{obat_id}.mp3` lalu `/audio/{bahasa}/{aturan_id}.mp3`. Jika salah satu file belum tersedia atau gagal dimuat, tampilan pasien tetap menampilkan teks aturan pakai lengkap beserta pesan fallback yang jelas.

## Catatan Lisensi Sumber Audio

- **Bahasa Jawa (`jv`) & Bahasa Sunda (`su`)**: merujuk ke korpus **`google/language-resources`** (**OpenSLR SLR41** untuk Jawa dan **OpenSLR SLR44** untuk Sunda).
- **Bahasa Madura (`mad`)**: menggunakan checkpoint **`facebook/mms-tts-mad`** dengan lisensi **CC-BY-NC 4.0** (riset, demo, dan pilot non-komersial).

## Struktur Rute

- `#/` — halaman utama (hero, layanan, tentang, statistik, buletin pembaruan, footer).
- `#/login` — masuk atau daftar akun apoteker baru dengan Supabase Auth (`#/login?mode=register` untuk langsung membuka tab daftar).
- `#/apoteker` — verifikasi audio ganda wajib, penerbitan QR token acak, tabel status etiket, dan cetak stiker thermal **50×30 mm**.
- `#/e/{token}` — halaman pasien kontras tinggi WCAG 2.2 dengan tombol **Putar** besar dan fallback teks penuh.

## Menjalankan & Deploy (Cloudflare Pages / Workers)

```bash
npm install
npm run dev      # server lokal
npm run lint     # pengecekan TypeScript (tsc --noEmit)
npm run build    # hasil produksi ke dist/
```

Pengaturan Cloudflare Pages (Node 22 dari `.nvmrc`):
- **Framework preset**: `Vite`
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Environment variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
