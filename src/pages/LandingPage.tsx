import heroPharmacyImg from '../assets/images/hero_pharmacy_capsules_1798041180260.jpg';
import serviceEtiketImg from '../assets/images/service_etiket_obat_1798196505371.jpg';
import serviceAudioImg from '../assets/images/service_audio_bahasa_1798196504925.jpg';
import serviceQrImg from '../assets/images/service_qr_thermal_1798196506532.jpg';
import servicePasienImg from '../assets/images/service_tampilan_pasien_1798196505994.jpg';
import aboutClinicImg from '../assets/images/about_modern_clinic_1798041179217.jpg';

import type { Obat } from '../types';

interface LandingPageProps {
  isAuthenticated: boolean;
  obatList: Obat[];
  onGoToAuth: (mode?: 'login' | 'register') => void;
  onGoToDashboard: () => void;
}

function BrandMark() {
  return (
    <svg className="brand-logo-svg" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <circle cx="18" cy="18" r="17" fill="#0f3d1e" />
      <path
        d="M11 22c0-6 4.5-10.5 11.5-11 0.3 6.5-4 11.5-10.5 12-0.4 0-1-0.2-1-1Z"
        fill="#a8d85e"
      />
      <path
        d="M12.5 23.5c3.2-2.6 6.2-5.6 8.8-9.2"
        stroke="#0f3d1e"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="24.5" cy="11.5" r="3" fill="#f08a1c" />
    </svg>
  );
}

function ArrowRightIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 10h12" />
      <path d="M11 5l5 5-5 5" />
    </svg>
  );
}

export function LandingPage({
  isAuthenticated,
  obatList,
  onGoToAuth,
  onGoToDashboard,
}: LandingPageProps) {
  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  const services = [
    {
      title: 'Etiket Obat',
      href: isAuthenticated ? '#/apoteker' : '#/login',
      img: serviceEtiketImg,
      alt: 'Botol obat putih berlabel hijau dengan kapsul dan tablet',
      tone: 'bar-forest',
      bgClass: 'media-lime',
    },
    {
      title: 'Audio 4 Bahasa',
      href: isAuthenticated ? '#/apoteker' : '#/login',
      img: serviceAudioImg,
      alt: 'Speaker putih kecil memancarkan gelombang suara lembut di samping botol obat',
      tone: 'bar-amber',
      bgClass: 'media-peach',
    },
    {
      title: 'QR Thermal 50×30 mm',
      href: isAuthenticated ? '#/apoteker' : '#/login',
      img: serviceQrImg,
      alt: 'Printer stiker thermal mencetak label QR code 50×30 mm di samping botol obat',
      tone: 'bar-emerald',
      bgClass: 'media-mint',
    },
    {
      title: 'Tampilan Pasien',
      href: '#/e',
      img: servicePasienImg,
      alt: 'Tangan memegang ponsel menampilkan tombol Putar hijau besar di dekat botol obat',
      tone: 'bar-orange',
      bgClass: 'media-apricot',
    },
  ];

  return (
    <div className="landing-page">
      <header className="site-header no-print">
        <div className="container header-inner">
          <a href="#/" className="brand-link" aria-label="SuaraEtiket Beranda">
            <BrandMark />
            <span className="brand-wordmark">SuaraEtiket</span>
          </a>

          <nav className="header-nav" aria-label="Navigasi utama">
            <button type="button" className="nav-item" onClick={() => scrollToSection('beranda')}>
              Beranda
            </button>
            <button type="button" className="nav-item" onClick={() => scrollToSection('layanan')}>
              Layanan
            </button>
            <button type="button" className="nav-item" onClick={() => scrollToSection('obat')}>
              Obat
            </button>
            <button type="button" className="nav-item" onClick={() => scrollToSection('tentang')}>
              Tentang
            </button>
          </nav>

          <button
            type="button"
            className="btn btn-primary btn-sm nav-action"
            onClick={() => (isAuthenticated ? onGoToDashboard() : onGoToAuth('login'))}
          >
            {isAuthenticated ? 'Dashboard' : 'Masuk'}
          </button>
        </div>
      </header>

      <main id="konten-utama">
        <section id="beranda" className="hero-section">
          <div className="container hero-grid">
            <div className="hero-copy">
              <h1 className="hero-title">
                Etiket Obat Bersuara <span className="accent-orange">Lebih Jelas</span>
              </h1>
              <p className="hero-subtitle">
                Aturan minum obat dalam suara bahasa Indonesia, Jawa, Sunda, dan Madura dengan ikon
                waktu besar serta stiker QR terverifikasi apoteker.
              </p>
              <div className="hero-cta-row">
                <button
                  type="button"
                  className="btn btn-primary btn-hero"
                  onClick={() => (isAuthenticated ? onGoToDashboard() : onGoToAuth('login'))}
                >
                  <span>{isAuthenticated ? 'Buka Workspace' : 'Masuk Apoteker'}</span>
                  <ArrowRightIcon className="icon-arrow" />
                </button>
                <a className="hero-text-link" href="#/e">
                  Buka Kode QR Pasien
                </a>
              </div>
            </div>

            <div className="hero-media-frame">
              <div className="arc-backdrop" aria-hidden="true" />
              <div className="hero-image-shell">
                <img
                  src={heroPharmacyImg}
                  alt="Botol obat putih dengan kapsul hijau, oranye, dan tablet bulat"
                  className="hero-img"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          </div>

          <div className="container">
            <div className="benefits-strip" aria-label="Keunggulan layanan">
              <div className="benefit-cell">
                <span className="benefit-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3Z" />
                    <path d="M9 12l2 2 4-4" />
                  </svg>
                </span>
                <strong>Terverifikasi Apoteker</strong>
              </div>
              <div className="benefit-cell">
                <span className="benefit-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 5L6 9H3v6h3l5 4V5Z" />
                    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  </svg>
                </span>
                <strong>Audio 4 Bahasa</strong>
              </div>
              <div className="benefit-cell">
                <span className="benefit-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="4" width="6" height="6" rx="1" />
                    <rect x="14" y="4" width="6" height="6" rx="1" />
                    <rect x="4" y="14" width="6" height="6" rx="1" />
                    <path d="M14 14h3v3h-3zM20 14v6h-6" />
                  </svg>
                </span>
                <strong>Tanpa Data Pribadi</strong>
              </div>
              <div className="benefit-cell">
                <span className="benefit-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
                    <path d="M8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
                    <path d="M2 20c0-3 2.7-5 6-5s6 2 6 5" />
                  </svg>
                </span>
                <strong>Ramah Lansia</strong>
              </div>
            </div>
          </div>
        </section>

        <section id="layanan" className="section-block">
          <div className="container">
            <div className="section-heading-center">
              <div className="section-kicker-row">
                <span className="kicker-line" aria-hidden="true" />
                <span className="section-kicker">Layanan Utama</span>
                <span className="kicker-line" aria-hidden="true" />
              </div>
              <h2>Sederhana di Apotek, Mudah di Rumah</h2>
            </div>

            <div className="services-grid">
              {services.map((item) => (
                <a key={item.title} href={item.href} className="service-card">
                  <div className={`service-media ${item.bgClass}`}>
                    <img
                      src={item.img}
                      alt={item.alt}
                      className="service-img"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className={`service-bar ${item.tone}`}>
                    <span>{item.title}</span>
                    <span className="service-arrow-circle" aria-hidden="true">
                      <ArrowRightIcon className="icon-arrow-sm" />
                    </span>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section id="obat" className="section-block section-obat">
          <div className="container">
            <div className="section-heading-center">
              <div className="section-kicker-row">
                <span className="kicker-line" aria-hidden="true" />
                <span className="section-kicker">Katalog Terdaftar</span>
                <span className="kicker-line" aria-hidden="true" />
              </div>
              <h2>Obat Layanan Primer yang Sudah Terdaftar</h2>
              <p className="obat-section-sub">
                Cakupan purwarupa berfokus pada 10–15 jenis obat umum dan penyakit kronis yang
                lazim diresepkan di fasilitas layanan primer.
              </p>
            </div>

            {obatList.length === 0 ? (
              <div className="obat-empty-box" role="status">
                <p>
                  Belum ada obat aktif yang terbaca dari database Supabase. Jalankan seed daftar
                  obat di <code>supabase/schema.sql</code> atau tambahkan lewat dashboard apoteker.
                </p>
              </div>
            ) : (
              <div className="obat-grid" aria-label={`Daftar ${obatList.length} obat terdaftar`}>
                {obatList.map((item) => (
                  <article key={item.id} className="obat-item-card">
                    <span className="obat-code mono">{item.id}</span>
                    <div className="obat-info">
                      <strong className="obat-name">{item.nama}</strong>
                      <span className="obat-meta">
                        {item.dosis} · {item.bentuk}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        <section id="tentang" className="section-block section-about">
          <div className="container">
            <div className="about-grid">
              <div className="about-copy">
                <div className="section-kicker-row left">
                  <span className="kicker-line short" aria-hidden="true" />
                  <span className="section-kicker">Tentang SuaraEtiket</span>
                </div>
                <h2 className="about-title">Alur Singkat yang Menjaga Keamanan Obat</h2>
                <p className="about-text">
                  Apoteker masuk, mengelola katalog obat dan aturan pakai dalam 4 bahasa,
                  mendengarkan kedua klip audio, lalu mencetak stiker QR 50×30 mm tanpa menyimpan
                  nama atau NIK pasien. Pasien cukup memindai QR dan menekan tombol Putar.
                </p>
                <p className="about-note">
                  Melengkapi etiket Braille yang ada dan wajib diverifikasi apoteker.
                </p>
                <div className="about-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-hero"
                    onClick={() => (isAuthenticated ? onGoToDashboard() : onGoToAuth('register'))}
                  >
                    <span>{isAuthenticated ? 'Buka Workspace' : 'Daftar Akun Apotek'}</span>
                    <ArrowRightIcon className="icon-arrow" />
                  </button>
                </div>
              </div>

              <div className="about-media-frame">
                <div className="arc-backdrop arc-left" aria-hidden="true" />
                <div className="about-image-shell">
                  <img
                    src={aboutClinicImg}
                    alt="Gedung klinik dan apotek modern dikelilingi pepohonan hijau"
                    className="about-img"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
            </div>

            <div className="stats-bar" aria-label="Ringkasan kapabilitas layanan">
              <div className="stat-cell">
                <strong className="stat-number">{obatList.length}</strong>
                <span className="stat-label">Obat Terdaftar (Layanan Primer)</span>
              </div>
              <div className="stat-cell">
                <strong className="stat-number">4</strong>
                <span className="stat-label">Bahasa (ID, Jawa, Sunda, Madura)</span>
              </div>
              <div className="stat-cell">
                <strong className="stat-number">50×30 mm</strong>
                <span className="stat-label">Stiker Thermal QR</span>
              </div>
              <div className="stat-cell">
                <strong className="stat-number">0 PII</strong>
                <span className="stat-label">Tanpa Data Pribadi Pasien</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer no-print">
        <div className="container footer-top">
          <a href="#/" className="brand-link">
            <BrandMark />
            <span className="brand-wordmark">SuaraEtiket</span>
          </a>

          <nav className="footer-nav" aria-label="Tautan footer">
            <button type="button" className="footer-link" onClick={() => scrollToSection('beranda')}>
              Beranda
            </button>
            <button type="button" className="footer-link" onClick={() => scrollToSection('layanan')}>
              Layanan
            </button>
            <button type="button" className="footer-link" onClick={() => scrollToSection('obat')}>
              Obat
            </button>
            <button type="button" className="footer-link" onClick={() => scrollToSection('tentang')}>
              Tentang
            </button>
            <a className="footer-link" href="#/login">
              Masuk
            </a>
            <a className="footer-link" href="#/e">
              Kode QR Pasien
            </a>
          </nav>

          <p className="footer-copy">© 2026 SuaraEtiket</p>
        </div>
      </footer>
    </div>
  );
}
