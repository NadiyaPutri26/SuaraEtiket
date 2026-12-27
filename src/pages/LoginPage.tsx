import { useEffect, useState, type FormEvent } from 'react';
import {
  isSupabaseConfigured,
  resendConfirmationEmail,
  signInPharmacist,
  signInWithGoogleOAuth,
  signUpPharmacist,
} from '../lib/supabase';

interface LoginPageProps {
  initialMode?: 'login' | 'register';
  onLoginSuccess: () => void;
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.82-.07-1.64-.22-2.43H12v4.61h6.45a5.5 5.5 0 0 1-2.39 3.62v3h3.87c2.27-2.09 3.57-5.17 3.57-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.92l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28a7.22 7.22 0 0 1 0-4.56v-3.1h-4A12 12 0 0 0 0 12c0 1.93.46 3.76 1.28 5.38l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.43-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

const REGISTER_DRAFT_KEY = 'suaraetiket_draft_register';

interface RegisterDraft {
  namaApoteker: string;
  namaInstansi: string;
  nomorSipa: string;
  teleponInstansi: string;
  alamatInstansi: string;
  email: string;
}

function readRegisterDraft(): RegisterDraft | null {
  try {
    const raw = sessionStorage.getItem(REGISTER_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as RegisterDraft;
  } catch {
    return null;
  }
}

export function LoginPage({ initialMode = 'login', onLoginSuccess }: LoginPageProps) {
  const initialDraft = readRegisterDraft();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [namaApoteker, setNamaApoteker] = useState(initialDraft?.namaApoteker ?? '');
  const [namaInstansi, setNamaInstansi] = useState(initialDraft?.namaInstansi ?? '');
  const [nomorSipa, setNomorSipa] = useState(initialDraft?.nomorSipa ?? '');
  const [teleponInstansi, setTeleponInstansi] = useState(initialDraft?.teleponInstansi ?? '');
  const [alamatInstansi, setAlamatInstansi] = useState(initialDraft?.alamatInstansi ?? '');
  const [email, setEmail] = useState(initialDraft?.email ?? '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showResend, setShowResend] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);

  useEffect(() => {
    try {
      const payload: RegisterDraft = {
        namaApoteker,
        namaInstansi,
        nomorSipa,
        teleponInstansi,
        alamatInstansi,
        email,
      };
      const hasAny = Object.values(payload).some((val) => val.trim().length > 0);
      if (hasAny) {
        sessionStorage.setItem(REGISTER_DRAFT_KEY, JSON.stringify(payload));
      } else {
        sessionStorage.removeItem(REGISTER_DRAFT_KEY);
      }
    } catch {
      // ignore
    }
  }, [namaApoteker, namaInstansi, nomorSipa, teleponInstansi, alamatInstansi, email]);

  function switchMode(nextMode: 'login' | 'register') {
    setMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
    setShowResend(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setShowResend(false);

    const cleanEmail = email.trim();
    const cleanApoteker = namaApoteker.trim();
    const cleanInstansi = namaInstansi.trim();
    const cleanSipa = nomorSipa.trim();
    const cleanTelp = teleponInstansi.trim();
    const cleanAlamat = alamatInstansi.trim();

    if (mode === 'register') {
      if (!cleanApoteker) {
        setErrorMsg('Nama lengkap apoteker wajib diisi.');
        return;
      }
      if (!cleanInstansi) {
        setErrorMsg('Nama apotek atau instansi wajib diisi.');
        return;
      }
      if (!cleanSipa) {
        setErrorMsg('Nomor SIPA wajib diisi.');
        return;
      }
      if (!cleanTelp) {
        setErrorMsg('Nomor telepon apotek wajib diisi.');
        return;
      }
      if (!cleanAlamat) {
        setErrorMsg('Alamat apotek wajib diisi.');
        return;
      }
    }

    if (!cleanEmail || !password) {
      setErrorMsg('Email dan kata sandi wajib diisi.');
      return;
    }

    if (mode === 'register' && password.length < 6) {
      setErrorMsg('Kata sandi minimal 6 karakter.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await signInPharmacist(cleanEmail, password);
        onLoginSuccess();
      } else {
        const result = await signUpPharmacist(
          cleanEmail,
          password,
          cleanApoteker,
          cleanInstansi,
          cleanSipa,
          cleanTelp,
          cleanAlamat
        );
        if (result.needsEmailConfirmation) {
          try {
            sessionStorage.removeItem(REGISTER_DRAFT_KEY);
          } catch {
            // ignore
          }
          setSuccessMsg(
            'Pendaftaran berhasil. Silakan cek kotak masuk atau folder spam email Anda untuk mengonfirmasi akun sebelum masuk.'
          );
          setMode('login');
          setShowResend(true);
          setPassword('');
        } else {
          try {
            sessionStorage.removeItem(REGISTER_DRAFT_KEY);
          } catch {
            // ignore
          }
          onLoginSuccess();
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : mode === 'login'
            ? 'Gagal masuk. Periksa kembali email dan kata sandi.'
            : 'Gagal mendaftarkan akun baru.';
      setErrorMsg(msg);
      if (msg.toLowerCase().includes('belum dikonfirmasi')) {
        setShowResend(true);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleResendConfirmation() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Masukkan email Anda terlebih dahulu.');
      return;
    }
    setResendLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await resendConfirmationEmail(cleanEmail);
      setSuccessMsg(
        `Tautan konfirmasi baru telah dikirim ke ${cleanEmail}. Periksa kotak masuk atau folder spam.`
      );
      setShowResend(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim ulang email konfirmasi.'
      );
    } finally {
      setResendLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setErrorMsg('');
    setSuccessMsg('');
    setShowResend(false);
    setGoogleLoading(true);
    try {
      await signInWithGoogleOAuth();
    } catch (err) {
      setGoogleLoading(false);
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghubungkan akun Google. Coba lagi.'
      );
    }
  }

  return (
    <main className="login-page" id="konten-utama">
      <div className="container login-grid">
        <section className="login-intro" aria-labelledby="login-heading">
          <a href="#/" className="back-home-link">
            <span aria-hidden="true">←</span> Kembali ke Beranda
          </a>

          <h1 id="login-heading">
            Ruang Kerja Apoteker <span className="accent-orange">SuaraEtiket</span>
          </h1>
          <p className="lead-text">
            Atur daftar obat, susun aturan pakai dalam empat bahasa, dengarkan verifikasi audio, dan
            cetak stiker QR 50×30 mm untuk pasien Anda.
          </p>

          <p className="muted-sm">
            Pasien yang sudah memiliki stiker QR dapat membuka{' '}
            <a className="text-link" href="#/e">
              halaman pencarian kode etiket
            </a>{' '}
            tanpa perlu masuk akun.
          </p>
        </section>

        <section className="card login-card" aria-labelledby="form-login-title">
          <div className="auth-tabs" role="tablist" aria-label="Mode akses apoteker">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'is-active' : ''}`}
              onClick={() => switchMode('login')}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-tab ${mode === 'register' ? 'is-active' : ''}`}
              onClick={() => switchMode('register')}
            >
              Daftar Akun
            </button>
          </div>

          <div className="auth-head">
            <h2 id="form-login-title">
              {mode === 'login' ? 'Masuk ke Akun Anda' : 'Buat Akun Apoteker'}
            </h2>
            <p className="muted-sm">
              {mode === 'login'
                ? 'Masuk memakai email terdaftar atau akun Google.'
                : 'Lengkapi nama, nomor SIPA, dan data apotek instansi Anda.'}
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div className="alert-danger" role="alert">
              Koneksi layanan belum dikonfigurasi. Hubungi tim pengembang atau periksa pengaturan
              server aplikasi.
            </div>
          )}

          <button
            type="button"
            className="btn btn-outline btn-block btn-google"
            onClick={handleGoogleLogin}
            disabled={loading || googleLoading || !isSupabaseConfigured}
          >
            <GoogleIcon />
            <span>
              {googleLoading ? 'Mengalihkan ke Google…' : 'Lanjutkan dengan Google'}
            </span>
          </button>
          <p className="google-hint muted-xs">
            Baru pertama kali masuk lewat Google? Data instansi, SIPA, telepon, dan alamat akan diminta satu kali
            sebelum masuk ke ruang kerja.
          </p>

          <div className="divider-line" aria-hidden="true">
            <span>atau gunakan email</span>
          </div>

          <form onSubmit={handleSubmit} className="stack-md" noValidate>
            {mode === 'register' && (
              <>
                <div className="field">
                  <label htmlFor="reg-nama">Nama Apoteker *</label>
                  <input
                    id="reg-nama"
                    type="text"
                    autoComplete="name"
                    placeholder="Contoh: apt. Ratna Dewi"
                    value={namaApoteker}
                    onChange={(e) => setNamaApoteker(e.target.value)}
                    disabled={loading || googleLoading || !isSupabaseConfigured}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="reg-sipa">Nomor SIPA *</label>
                  <input
                    id="reg-sipa"
                    type="text"
                    placeholder="Contoh: 19950101/SIPA_35.73/2026"
                    value={nomorSipa}
                    onChange={(e) => setNomorSipa(e.target.value)}
                    disabled={loading || googleLoading || !isSupabaseConfigured}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="reg-instansi">Nama Apotek / Instansi *</label>
                  <input
                    id="reg-instansi"
                    type="text"
                    autoComplete="organization"
                    placeholder="Contoh: Apotek Sehat Sentosa"
                    value={namaInstansi}
                    onChange={(e) => setNamaInstansi(e.target.value)}
                    disabled={loading || googleLoading || !isSupabaseConfigured}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="reg-telp">Nomor Telepon Apotek *</label>
                  <input
                    id="reg-telp"
                    type="tel"
                    placeholder="Contoh: (0341) 123456 / 08123456"
                    value={teleponInstansi}
                    onChange={(e) => setTeleponInstansi(e.target.value)}
                    disabled={loading || googleLoading || !isSupabaseConfigured}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="reg-alamat">Alamat Apotek / Instansi *</label>
                  <textarea
                    id="reg-alamat"
                    rows={2}
                    placeholder="Jalan, kecamatan, kota/kabupaten"
                    value={alamatInstansi}
                    onChange={(e) => setAlamatInstansi(e.target.value)}
                    disabled={loading || googleLoading || !isSupabaseConfigured}
                    required
                  />
                </div>
              </>
            )}

            <div className="field">
              <label htmlFor="login-email">Email *</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="apoteker@apotekanda.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading || googleLoading || !isSupabaseConfigured}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="login-password">Kata Sandi *</label>
              <input
                id="login-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'login' ? 'Masukkan kata sandi' : 'Minimal 6 karakter'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading || googleLoading || !isSupabaseConfigured}
                required
              />
            </div>

            {errorMsg && (
              <div className="alert-danger" role="alert">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="alert-ok" role="status">
                {successMsg}
              </div>
            )}

            {showResend && mode === 'login' && (
              <button
                type="button"
                className="btn btn-outline btn-block"
                onClick={handleResendConfirmation}
                disabled={resendLoading || loading || googleLoading || !isSupabaseConfigured}
              >
                {resendLoading ? 'Mengirim ulang…' : 'Kirim Ulang Email Konfirmasi'}
              </button>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading || googleLoading || !isSupabaseConfigured}
            >
              {loading ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Daftar Akun'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
