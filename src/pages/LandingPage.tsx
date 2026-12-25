import { useState, type FormEvent } from 'react';
import { Menu, X, Plus, Minus, ArrowRight, Mail, Clock, MessageSquare } from 'lucide-react';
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

const CONTACT_EMAIL = 'kontak@suaraetiket.id';

const FEATURES = [
  {
    index: '01',
    title: 'Audio aturan pakai 4 bahasa',
    desc: 'Instruksi minum obat dibacakan dalam Bahasa Indonesia, Jawa, Sunda, dan Madura dengan tempo tenang agar mudah diikuti di rumah.',
    detail: 'Indonesia · Jawa · Sunda · Madura',
    img: serviceAudioImg,
    alt: 'Speaker putih kecil memancarkan gelombang suara lembut di samping botol obat',
  },
  {
    index: '02',
    title: 'Wajib didengar & diverifikasi apoteker',
    desc: 'Sebelum stiker QR diterbitkan, apoteker memutar audio aturan pakai lalu mencentang kesesuaiannya dengan resep.',
    detail: 'Kontrol mutu di setiap etiket',
    img: serviceEtiketImg,
    alt: 'Botol obat putih berlabel hijau dengan kapsul dan tablet',
  },
  {
    index: '03',
    title: 'Stiker QR thermal 50×30 mm',
    desc: 'Format cetak kontras tinggi yang siap dipakai pada printer thermal apotek. Kode QR hanya berisi token acak tanpa identitas pasien.',
    detail: 'Ukuran standar 50×30 mm',
    img: serviceQrImg,
    alt: 'Printer stiker thermal mencetak label QR code 50×30 mm di samping botol obat',
  },
  {
    index: '04',
    title: 'Halaman pasien sederhana & ramah lansia',
    desc: 'Cukup pindai QR dengan kamera ponsel. Tampilan bebas iklan dengan ikon waktu pagi, siang, malam dan satu tombol Putar besar.',
    detail: 'Tanpa instalasi aplikasi tambahan',
    img: servicePasienImg,
    alt: 'Tangan memegang ponsel menampilkan tombol Putar hijau besar di dekat botol obat',
  },
];

const STEPS = [
  {
    num: '1',
    title: 'Pilih obat, aturan, dan bahasa',
    desc: 'Apoteker memilih obat, frekuensi minum, waktu makan, serta bahasa yang paling dipahami pasien.',
  },
  {
    num: '2',
    title: 'Dengarkan & verifikasi audio',
    desc: 'Audio aturan pakai diputar hingga selesai. Tombol simpan QR terbuka setelah kesesuaian resep dicentang.',
  },
  {
    num: '3',
    title: 'Cetak QR, pasien tinggal memindai',
    desc: 'Tempel stiker 50×30 mm pada kemasan. Di rumah, pasien atau keluarga memindai QR lalu menekan Putar.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Apakah pasien harus mengunduh aplikasi atau membuat akun?',
    a: 'Tidak. Pasien cukup memindai kode QR pada stiker obat menggunakan kamera ponsel biasa, lalu halaman petunjuk suara langsung terbuka di browser.',
  },
  {
    q: 'Bahasa apa saja yang didukung SuaraEtiket?',
    a: 'Saat ini tersedia empat pilihan bahasa: Bahasa Indonesia, Bahasa Jawa, Bahasa Sunda, dan Bahasa Madura. Audio aturan pakai untuk bahasa daerah disimpan sebagai file MP3 statis agar ringan dan stabil diputar.',
  },
  {
    q: 'Apakah nama, alamat, atau NIK pasien disimpan di sistem?',
    a: 'Tidak ada data pribadi pasien yang disimpan pada tabel publik maupun URL kode QR. Setiap stiker hanya memuat token acak yang merujuk ke nama obat, aturan pakai, dan pilihan bahasa.',
  },
  {
    q: 'Mengapa apoteker harus mendengarkan audio terlebih dahulu?',
    a: 'Kesalahan mendengar dosis dapat membahayakan pasien. Pemeriksaan wajib ini memastikan pengucapan aturan pakai sesuai resep sebelum stiker diberikan.',
  },
  {
    q: 'Obat apa saja yang tersedia di sistem?',
    a: 'Sistem dirancang fleksibel untuk obat umum dan obat penyakit kronis yang lazim diresepkan di layanan primer. Apoteker dapat mengelola katalog obat, aturan pakai, dan file MP3 langsung melalui dashboard.',
  },
  {
    q: 'Apakah SuaraEtiket menggantikan etiket Braille?',
    a: 'Tidak. SuaraEtiket hadir untuk melengkapi etiket cetak maupun etiket Braille yang sudah ada agar pasien lansia, tunanetra, dan pembaca pemula lebih terbantu saat minum obat di rumah.',
  },
];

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
      <circle cx="24.5" cy="11.5" r="3" fill="#e67e0f" />
    </svg>
  );
}

export function LandingPage({
  isAuthenticated,
  obatList,
  onGoToAuth,
  onGoToDashboard,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // State form kontak
  const [senderName, setSenderName] = useState('');
  const [senderContact, setSenderContact] = useState('');
  const [topic, setTopic] = useState('Kolaborasi apotek atau puskesmas');
  const [message, setMessage] = useState('');
  const [contactError, setContactError] = useState('');
  const [preparedMailto, setPreparedMailto] = useState('');

  function scrollToSection(id: string) {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handlePrimaryAction() {
    setMobileMenuOpen(false);
    if (isAuthenticated) {
      onGoToDashboard();
    } else {
      onGoToAuth('login');
    }
  }

  function handleContactSubmit(e: FormEvent) {
    e.preventDefault();
    setContactError('');
    setPreparedMailto('');

    const cleanName = senderName.trim();
    const cleanContact = senderContact.trim();
    const cleanMessage = message.trim();

    if (!cleanName || !cleanContact || !cleanMessage) {
      setContactError('Mohon lengkapi nama, email atau nomor kontak, dan isi pesan Anda.');
      return;
    }

    const subject = encodeURIComponent(`[SuaraEtiket] ${topic} — ${cleanName}`);
    const body = encodeURIComponent(
      `Nama: ${cleanName}\nKontak: ${cleanContact}\nTopik: ${topic}\n\nPesan:\n${cleanMessage}`
    );
    setPreparedMailto(`mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`);
  }

  const navItems = [
    { id: 'fitur', label: 'Fitur' },
    { id: 'cara-kerja', label: 'Cara Kerja' },
    { id: 'tentang', label: 'Tentang' },
    { id: 'faq', label: 'FAQ' },
    { id: 'kontak', label: 'Kontak' },
  ];

  const obatCountLabel = obatList.length > 0 ? String(obatList.length) : '10–15';

  return (
    <div className="landing-page">
      <header className="site-header no-print">
        <div className="container header-inner">
          <a href="#/" className="brand-link" aria-label="SuaraEtiket Beranda">
            <BrandMark />
            <span className="brand-wordmark">SuaraEtiket</span>
          </a>

          <nav className="header-nav" aria-label="Navigasi utama">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="nav-item"
                onClick={() => scrollToSection(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="header-right">
            <button
              type="button"
              className="btn btn-primary btn-sm header-cta-desktop"
              onClick={handlePrimaryAction}
            >
              {isAuthenticated ? 'Dashboard' : 'Masuk'}
            </button>

            <button
              type="button"
              className="mobile-menu-btn"
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="mobile-nav-drawer" aria-label="Navigasi seluler">
            <div className="container mobile-nav-inner">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="mobile-nav-link"
                  onClick={() => scrollToSection(item.id)}
                >
                  {item.label}
                </button>
              ))}
              <div className="mobile-nav-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={handlePrimaryAction}
                >
                  {isAuthenticated ? 'Buka Dashboard' : 'Masuk Apoteker'}
                </button>
                <a
                  href="#/e"
                  className="btn btn-outline btn-block"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Cek Kode QR Pasien
                </a>
              </div>
            </div>
          </nav>
        )}
      </header>

      <main id="konten-utama">
        {/* Hero */}
        <section id="beranda" className="hero-section">
          <div className="container">
            <div className="hero-grid">
              <div className="hero-copy">
                <h1 className="hero-title">
                  Etiket obat yang bisa didengar dengan jelas.
                </h1>
                <p className="hero-subtitle">
                  SuaraEtiket membantu pasien lansia, tunanetra, dan keluarga memahami aturan minum
                  obat melalui suara bahasa Indonesia, Jawa, Sunda, dan Madura serta stiker QR yang
                  telah diverifikasi apoteker.
                </p>
                <div className="hero-cta-row">
                  <button
                    type="button"
                    className="btn btn-primary btn-hero"
                    onClick={handlePrimaryAction}
                  >
                    <span>{isAuthenticated ? 'Buka Workspace' : 'Masuk Apoteker'}</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                  <a className="hero-text-link" href="#/e">
                    Cek Kode QR Pasien
                  </a>
                </div>
              </div>

              <div className="hero-media-frame">
                <img
                  src={heroPharmacyImg}
                  alt="Botol obat putih dengan kapsul hijau, oranye, dan tablet bulat"
                  className="hero-img"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            <div className="hero-meta-strip" aria-label="Ringkasan layanan">
              <span>4 pilihan bahasa audio</span>
              <span className="meta-sep" aria-hidden="true">·</span>
              <span>Verifikasi wajib apoteker</span>
              <span className="meta-sep" aria-hidden="true">·</span>
              <span>Stiker thermal 50×30 mm</span>
              <span className="meta-sep" aria-hidden="true">·</span>
              <span>Tanpa data pribadi pasien</span>
            </div>
          </div>
        </section>

        {/* Fitur Utama */}
        <section id="fitur" className="section-block">
          <div className="container">
            <div className="section-head-editorial">
              <h2 className="section-title">Fitur utama</h2>
              <p className="section-lead">
                Dirancang agar cepat dipakai apoteker saat menyerahkan resep dan tetap mudah
                didengar pasien ketika sudah di rumah.
              </p>
            </div>

            <div className="feature-bento">
              {FEATURES.map((item, idx) => (
                <article
                  key={item.index}
                  className={`feature-row ${idx % 2 === 1 ? 'is-reversed' : ''}`}
                >
                  <div className="feature-media">
                    <img
                      src={item.img}
                      alt={item.alt}
                      className="feature-img"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="feature-copy">
                    <span className="feature-index">{item.index}.</span>
                    <h3 className="feature-title">{item.title}</h3>
                    <p className="feature-desc">{item.desc}</p>
                    <p className="feature-detail">{item.detail}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Cara Kerja */}
        <section id="cara-kerja" className="section-block section-tinted">
          <div className="container">
            <div className="section-head-editorial">
              <h2 className="section-title">Cara kerja singkat</h2>
              <p className="section-lead">
                Tiga langkah sederhana dari meja apotek hingga obat aman diminum di rumah.
              </p>
            </div>

            <div className="steps-grid">
              {STEPS.map((step) => (
                <div key={step.num} className="step-item">
                  <span className="step-num">{step.num}</span>
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Tentang Aplikasi */}
        <section id="tentang" className="section-block">
          <div className="container">
            <div className="about-grid">
              <div className="about-media">
                <img
                  src={aboutClinicImg}
                  alt="Gedung klinik dan apotek modern dikelilingi pepohonan hijau"
                  className="about-img"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="about-copy">
                <h2 className="section-title">Tentang SuaraEtiket</h2>
                <p className="about-text">
                  Tidak semua pasien dapat membaca tulisan kecil pada etiket obat dengan mudah.
                  Sebagian lansia, pasien tunanetra, dan warga yang lebih nyaman berbahasa daerah
                  sering mengandalkan ingatan setelah pulang dari klinik atau puskesmas.
                </p>
                <p className="about-text">
                  SuaraEtiket membantu menutup celah tersebut dengan etiket QR bersuara dan dapat
                  digunakan oleh apoteker di seluruh Indonesia. Setiap apotek, klinik, maupun
                  puskesmas dapat mengelola daftar obat dan aturan pakai sendiri sesuai kebutuhan
                  layanan.
                </p>
                <p className="about-note">
                  Melengkapi etiket cetak maupun Braille yang ada — bukan sebagai pengganti.
                </p>

                <div className="about-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => (isAuthenticated ? onGoToDashboard() : onGoToAuth('register'))}
                  >
                    <span>{isAuthenticated ? 'Buka Workspace' : 'Daftar Akun Apotek'}</span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <div className="facts-row" aria-label="Ringkasan aplikasi">
              <div className="fact-item">
                <strong className="fact-value">4</strong>
                <span className="fact-label">Bahasa aktif (ID, Jawa, Sunda, Madura)</span>
              </div>
              <div className="fact-item">
                <strong className="fact-value">{obatCountLabel}</strong>
                <span className="fact-label">Obat layanan primer terdaftar</span>
              </div>
              <div className="fact-item">
                <strong className="fact-value">50×30 mm</strong>
                <span className="fact-label">Ukuran stiker thermal QR</span>
              </div>
              <div className="fact-item">
                <strong className="fact-value">0</strong>
                <span className="fact-label">Data pribadi pasien disimpan</span>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="section-block section-tinted">
          <div className="container faq-layout">
            <div className="faq-intro">
              <h2 className="section-title">Pertanyaan yang sering diajukan</h2>
              <p className="section-lead">
                Hal-hal penting seputar penggunaan, privasi pasien, bahasa audio, dan pengelolaan
                katalog oleh apoteker.
              </p>
            </div>

            <div className="faq-list">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.q} className="faq-item">
                    <button
                      type="button"
                      className="faq-trigger"
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${idx}`}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    >
                      <span>{item.q}</span>
                      <span className="faq-icon" aria-hidden="true">
                        {isOpen ? <Minus size={18} /> : <Plus size={18} />}
                      </span>
                    </button>
                    {isOpen && (
                      <div id={`faq-panel-${idx}`} className="faq-answer">
                        <p>{item.a}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Contact Person */}
        <section id="kontak" className="section-block">
          <div className="container contact-grid">
            <div className="contact-info">
              <h2 className="section-title">Hubungi kami</h2>
              <p className="section-lead">
                Ada pertanyaan, saran bahasa daerah, atau ingin mencoba SuaraEtiket di apotek dan
                puskesmas Anda? Silakan hubungi tim kami.
              </p>

              <dl className="contact-details">
                <div className="contact-detail-row">
                  <dt>
                    <MessageSquare size={17} aria-hidden="true" />
                    <span>Narahubung</span>
                  </dt>
                  <dd>Tim Pengembang SuaraEtiket</dd>
                </div>
                <div className="contact-detail-row">
                  <dt>
                    <Mail size={17} aria-hidden="true" />
                    <span>Email</span>
                  </dt>
                  <dd>
                    <a className="text-link" href={`mailto:${CONTACT_EMAIL}`}>
                      {CONTACT_EMAIL}
                    </a>
                  </dd>
                </div>
                <div className="contact-detail-row">
                  <dt>
                    <Clock size={17} aria-hidden="true" />
                    <span>Waktu respons</span>
                  </dt>
                  <dd>Senin–Jumat, 08.00–16.00 WIB</dd>
                </div>
              </dl>
            </div>

            <form className="contact-form" onSubmit={handleContactSubmit} noValidate>
              <div className="form-pair">
                <div className="field">
                  <label htmlFor="contact-name">Nama</label>
                  <input
                    id="contact-name"
                    type="text"
                    placeholder="Nama lengkap Anda"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="contact-email">Email atau WhatsApp</label>
                  <input
                    id="contact-email"
                    type="text"
                    placeholder="nama@instansi.id / 0812..."
                    value={senderContact}
                    onChange={(e) => setSenderContact(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="contact-topic">Keperluan</label>
                <select
                  id="contact-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                >
                  <option value="Kolaborasi apotek atau puskesmas">
                    Kolaborasi apotek atau puskesmas
                  </option>
                  <option value="Umpan balik & masukan bahasa daerah">
                    Umpan balik &amp; masukan bahasa daerah
                  </option>
                  <option value="Kendala teknis & pemutaran audio">
                    Kendala teknis &amp; pemutaran audio
                  </option>
                  <option value="Pertanyaan umum">Pertanyaan umum</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="contact-message">Pesan</label>
                <textarea
                  id="contact-message"
                  rows={4}
                  placeholder="Tuliskan pertanyaan atau kebutuhan Anda..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                />
              </div>

              {contactError && (
                <div className="alert-danger" role="alert">
                  {contactError}
                </div>
              )}

              {preparedMailto && (
                <div className="alert-ok" role="status">
                  Pesan siap dikirim.{' '}
                  <a className="text-link" href={preparedMailto}>
                    Buka aplikasi email Anda
                  </a>{' '}
                  untuk mengirimkannya ke {CONTACT_EMAIL}.
                </div>
              )}

              <button type="submit" className="btn btn-primary">
                Siapkan Pesan
              </button>
            </form>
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
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="footer-link"
                onClick={() => scrollToSection(item.id)}
              >
                {item.label}
              </button>
            ))}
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
