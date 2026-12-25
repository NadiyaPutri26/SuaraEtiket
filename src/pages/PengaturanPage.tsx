import { useState, type FormEvent } from 'react';
import { ShieldCheck, SlidersHorizontal, KeyRound, LogOut } from 'lucide-react';
import {
  getCookieConsent,
  saveCookieConsent,
  type CookieConsentValue,
} from '../lib/clientStorage';
import { signOutPharmacist, updateAccountPassword } from '../lib/supabase';
import {
  BAHASA_AKTIF,
  type AppSettings,
  type BahasaKode,
  type NotifikasiKategori,
} from '../types';

interface PengaturanPageProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  onGlobalSignOut: () => Promise<void>;
  onNotify: (input: {
    kategori: NotifikasiKategori;
    judul: string;
    pesan: string;
    tone: 'success' | 'error' | 'info';
  }) => void;
}

export function PengaturanPage({
  settings,
  onSaveSettings,
  onGlobalSignOut,
  onNotify,
}: PengaturanPageProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [consent, setConsent] = useState<CookieConsentValue>(
    () => getCookieConsent() ?? 'accepted'
  );

  function updateField<K extends keyof AppSettings>(key: K, value: AppSettings[K], label: string) {
    const next: AppSettings = { ...settings, [key]: value };
    onSaveSettings(next);
    onNotify({
      kategori: 'pengaturan',
      judul: 'Pengaturan disimpan',
      pesan: label,
      tone: 'success',
    });
  }

  function handleConsentChange(next: CookieConsentValue) {
    saveCookieConsent(next);
    setConsent(next);
    onNotify({
      kategori: 'pengaturan',
      judul: 'Preferensi privasi diperbarui',
      pesan:
        next === 'accepted'
          ? 'Cookie preferensi bahasa dan tampilan diaktifkan.'
          : 'Hanya cookie esensial sesi yang digunakan.',
      tone: 'info',
    });
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (newPassword.length < 6) {
      setPwError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setPwLoading(true);
    try {
      await updateAccountPassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess('Kata sandi akun berhasil diperbarui.');
      onNotify({
        kategori: 'pengaturan',
        judul: 'Kata sandi diperbarui',
        pesan: 'Gunakan kata sandi baru saat masuk kembali.',
        tone: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.';
      setPwError(msg);
      onNotify({
        kategori: 'pengaturan',
        judul: 'Gagal memperbarui kata sandi',
        pesan: msg,
        tone: 'error',
      });
    } finally {
      setPwLoading(false);
    }
  }

  async function handleSignOutEverywhere() {
    setSigningOutAll(true);
    try {
      await signOutPharmacist('global');
      await onGlobalSignOut();
    } catch {
      setSigningOutAll(false);
      onNotify({
        kategori: 'sistem',
        judul: 'Gagal keluar dari semua perangkat',
        pesan: 'Coba lagi beberapa saat.',
        tone: 'error',
      });
    }
  }

  return (
    <div className="stack-lg">
      <div className="settings-grid">
        <section className="card ws-card" aria-labelledby="set-pref-title">
          <div className="section-card-head">
            <SlidersHorizontal size={19} aria-hidden="true" />
            <div>
              <h2 id="set-pref-title">Preferensi Ruang Kerja &amp; Cetak</h2>
              <p className="muted-sm">Tersimpan otomatis di perangkat ini.</p>
            </div>
          </div>

          <div className="settings-list">
            <div className="setting-row">
              <div>
                <strong>Bahasa audio bawaan</strong>
                <p className="muted-xs">Dipilih otomatis saat membuka halaman cetak etiket QR.</p>
              </div>
              <select
                aria-label="Bahasa audio bawaan"
                value={settings.defaultBahasa}
                onChange={(e) =>
                  updateField(
                    'defaultBahasa',
                    e.target.value as BahasaKode,
                    `Bahasa audio bawaan diatur ke ${e.target.value.toUpperCase()}.`
                  )
                }
              >
                {BAHASA_AKTIF.map((b) => (
                  <option key={b.kode} value={b.kode}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="setting-row">
              <div>
                <strong>Ukuran teks tampilan</strong>
                <p className="muted-xs">Perbesar teks agar lebih nyaman dibaca di layar apotek.</p>
              </div>
              <div className="segmented-inline" role="group" aria-label="Ukuran teks">
                <button
                  type="button"
                  className={`seg-btn ${settings.textSize === 'normal' ? 'is-active' : ''}`}
                  onClick={() =>
                    updateField('textSize', 'normal', 'Ukuran teks diatur ke Normal.')
                  }
                >
                  Normal
                </button>
                <button
                  type="button"
                  className={`seg-btn ${settings.textSize === 'large' ? 'is-active' : ''}`}
                  onClick={() =>
                    updateField('textSize', 'large', 'Ukuran teks diatur ke Besar.')
                  }
                >
                  Besar
                </button>
              </div>
            </div>

            <label className="setting-row setting-toggle">
              <div>
                <strong>Notifikasi pop-up (toast)</strong>
                <p className="muted-xs">
                  Tampilkan pemberitahuan singkat di sudut bawah setiap aksi berhasil.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.toastsEnabled}
                onChange={(e) =>
                  updateField(
                    'toastsEnabled',
                    e.target.checked,
                    e.target.checked
                      ? 'Notifikasi pop-up diaktifkan.'
                      : 'Notifikasi pop-up dinonaktifkan (riwayat lonceng tetap tersimpan).'
                  )
                }
              />
            </label>

            <label className="setting-row setting-toggle">
              <div>
                <strong>Tampilkan kode tiket di stiker QR</strong>
                <p className="muted-xs">
                  Sertakan kode pendek acak (contoh: #a1b2c3d4) pada stiker thermal 50×30 mm.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.showTicketCodeOnSticker}
                onChange={(e) =>
                  updateField(
                    'showTicketCodeOnSticker',
                    e.target.checked,
                    e.target.checked
                      ? 'Kode tiket akan ditampilkan pada stiker QR.'
                      : 'Kode tiket disembunyikan dari tampilan stiker QR.'
                  )
                }
              />
            </label>
          </div>
        </section>

        <section className="card ws-card" aria-labelledby="set-sec-title">
          <div className="section-card-head">
            <KeyRound size={19} aria-hidden="true" />
            <div>
              <h2 id="set-sec-title">Keamanan Akun</h2>
              <p className="muted-sm">Perbarui kata sandi atau kelola sesi masuk Anda.</p>
            </div>
          </div>

          <form className="stack-md" onSubmit={handlePasswordSubmit} noValidate>
            <div className="field">
              <label htmlFor="pw-new">Kata Sandi Baru</label>
              <input
                id="pw-new"
                type="password"
                autoComplete="new-password"
                placeholder="Minimal 6 karakter"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={pwLoading}
              />
            </div>

            <div className="field">
              <label htmlFor="pw-confirm">Ulangi Kata Sandi Baru</label>
              <input
                id="pw-confirm"
                type="password"
                autoComplete="new-password"
                placeholder="Ketik ulang kata sandi baru"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={pwLoading}
              />
            </div>

            {pwError && (
              <div className="alert-danger" role="alert">
                {pwError}
              </div>
            )}
            {pwSuccess && (
              <div className="alert-ok" role="status">
                {pwSuccess}
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={pwLoading}>
              {pwLoading ? 'Menyimpan…' : 'Perbarui Kata Sandi'}
            </button>
          </form>

          <hr className="soft-rule" />

          <div className="setting-row">
            <div>
              <strong>Keluar dari semua perangkat</strong>
              <p className="muted-xs">Mengakhiri sesi aktif di semua browser yang terhubung.</p>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleSignOutEverywhere}
              disabled={signingOutAll}
            >
              <LogOut size={15} aria-hidden="true" />
              <span>{signingOutAll ? 'Memproses…' : 'Keluar Semua'}</span>
            </button>
          </div>
        </section>
      </div>

      <section className="card ws-card" aria-labelledby="set-privacy-title">
        <div className="section-card-head">
          <ShieldCheck size={19} aria-hidden="true" />
          <div>
            <h2 id="set-privacy-title">Privasi &amp; Preferensi Cookie</h2>
            <p className="muted-sm">
              SuaraEtiket tidak menyimpan nama, NIK, atau alamat pasien pada stiker QR maupun tabel
              publik.
            </p>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <strong>Mode penyimpanan cookie browser</strong>
            <p className="muted-xs">
              Pilih apakah preferensi bahasa dan filter boleh diingat oleh browser ini.
            </p>
          </div>
          <div className="segmented-inline" role="group" aria-label="Preferensi cookie">
            <button
              type="button"
              className={`seg-btn ${consent === 'accepted' ? 'is-active' : ''}`}
              onClick={() => handleConsentChange('accepted')}
            >
              Semua Preferensi
            </button>
            <button
              type="button"
              className={`seg-btn ${consent === 'essential' ? 'is-active' : ''}`}
              onClick={() => handleConsentChange('essential')}
            >
              Esensial Saja
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
