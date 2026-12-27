import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Save, Building2, UserRound, LogOut } from 'lucide-react';
import { updatePharmacistProfile } from '../lib/supabase';
import type { NotifikasiKategori, PharmacistProfile } from '../types';

interface ProfileDraft {
  namaApoteker: string;
  nomorSipa: string;
  namaInstansi: string;
  alamatInstansi: string;
  teleponInstansi: string;
}

function readProfileDraft(key: string): ProfileDraft | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as ProfileDraft;
  } catch {
    return null;
  }
}

interface ProfilPageProps {
  userId: string;
  userEmail: string;
  profile: PharmacistProfile | null;
  fallbackNamaApoteker: string;
  fallbackNamaInstansi?: string;
  fallbackNomorSipa?: string;
  fallbackTeleponInstansi?: string;
  fallbackAlamatInstansi?: string;
  onboardingMode?: boolean;
  onProfileSaved: (updated: PharmacistProfile) => void;
  onNotify?: (input: {
    kategori: NotifikasiKategori;
    judul: string;
    pesan: string;
    tone: 'success' | 'error' | 'info';
  }) => void;
  onSignOut?: () => void;
}

export function ProfilPage({
  userId,
  userEmail,
  profile,
  fallbackNamaApoteker,
  fallbackNamaInstansi = '',
  fallbackNomorSipa = '',
  fallbackTeleponInstansi = '',
  fallbackAlamatInstansi = '',
  onboardingMode = false,
  onProfileSaved,
  onNotify,
  onSignOut,
}: ProfilPageProps) {
  const draftKey = `suaraetiket_draft_profil_${userId}`;
  const initialDraft = readProfileDraft(draftKey);
  const isDirtyRef = useRef(Boolean(initialDraft));

  const [namaApoteker, setNamaApoteker] = useState(
    initialDraft?.namaApoteker ?? (profile?.nama_apoteker || fallbackNamaApoteker || '')
  );
  const [nomorSipa, setNomorSipa] = useState(
    initialDraft?.nomorSipa ?? (profile?.nomor_sipa || fallbackNomorSipa || '')
  );
  const [namaInstansi, setNamaInstansi] = useState(
    initialDraft?.namaInstansi ?? (profile?.nama_instansi || fallbackNamaInstansi || '')
  );
  const [alamatInstansi, setAlamatInstansi] = useState(
    initialDraft?.alamatInstansi ?? (profile?.alamat_instansi || fallbackAlamatInstansi || '')
  );
  const [teleponInstansi, setTeleponInstansi] = useState(
    initialDraft?.teleponInstansi ?? (profile?.telepon_instansi || fallbackTeleponInstansi || '')
  );

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (isDirtyRef.current) return;
    setNamaApoteker(profile?.nama_apoteker || fallbackNamaApoteker || '');
    setNomorSipa(profile?.nomor_sipa || fallbackNomorSipa || '');
    setNamaInstansi(profile?.nama_instansi || fallbackNamaInstansi || '');
    setAlamatInstansi(profile?.alamat_instansi || fallbackAlamatInstansi || '');
    setTeleponInstansi(profile?.telepon_instansi || fallbackTeleponInstansi || '');
  }, [
    userId,
    profile,
    fallbackNamaApoteker,
    fallbackNamaInstansi,
    fallbackNomorSipa,
    fallbackTeleponInstansi,
    fallbackAlamatInstansi,
  ]);

  useEffect(() => {
    if (!isDirtyRef.current) return;
    try {
      const payload: ProfileDraft = {
        namaApoteker,
        nomorSipa,
        namaInstansi,
        alamatInstansi,
        teleponInstansi,
      };
      sessionStorage.setItem(draftKey, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [draftKey, namaApoteker, nomorSipa, namaInstansi, alamatInstansi, teleponInstansi]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanApoteker = namaApoteker.trim();
    const cleanInstansi = namaInstansi.trim();
    const cleanSipa = nomorSipa.trim();
    const cleanTelp = teleponInstansi.trim();
    const cleanAlamat = alamatInstansi.trim();

    if (!cleanApoteker) {
      setErrorMsg('Nama lengkap apoteker wajib diisi.');
      return;
    }
    if (!cleanSipa) {
      setErrorMsg('Nomor SIPA wajib diisi.');
      return;
    }
    if (!cleanInstansi) {
      setErrorMsg('Nama apotek atau instansi wajib diisi.');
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

    setSaving(true);
    try {
      const saved = await updatePharmacistProfile({
        id: userId,
        email: userEmail,
        nama_apoteker: cleanApoteker,
        nama_instansi: cleanInstansi,
        alamat_instansi: cleanAlamat,
        telepon_instansi: cleanTelp,
        nomor_sipa: cleanSipa,
      });
      isDirtyRef.current = false;
      try {
        sessionStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      onProfileSaved(saved);
      setSuccessMsg('Profil apoteker dan apotek berhasil disimpan.');
      onNotify?.({
        kategori: 'profil',
        judul: onboardingMode ? 'Profil apotek dilengkapi' : 'Profil diperbarui',
        pesan: `${saved.nama_instansi} · ${saved.nama_apoteker}`,
        tone: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan perubahan profil.';
      setErrorMsg(msg);
      onNotify?.({
        kategori: 'profil',
        judul: 'Gagal menyimpan profil',
        pesan: msg,
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  const formContent = (
    <form className="stack-lg" onSubmit={handleSubmit} noValidate>
      <div className="profile-grid">
        <section className="card ws-card" aria-labelledby="profil-apoteker-title">
          <div className="section-card-head">
            <UserRound size={19} aria-hidden="true" />
            <div>
              <h2 id="profil-apoteker-title">Data Apoteker</h2>
              <p className="muted-sm">Ditampilkan pada bagian atas ruang kerja Anda.</p>
            </div>
          </div>

          <div className="stack-md">
            <div className="field">
              <label htmlFor="prof-nama">Nama Lengkap Apoteker *</label>
              <input
                id="prof-nama"
                type="text"
                placeholder="Contoh: apt. Ratna Dewi, S.Farm."
                value={namaApoteker}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setNamaApoteker(e.target.value);
                }}
                maxLength={120}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="prof-sipa">Nomor SIPA *</label>
              <input
                id="prof-sipa"
                className="mono"
                type="text"
                placeholder="Contoh: 19950101/SIPA_35.73/2026"
                value={nomorSipa}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setNomorSipa(e.target.value);
                }}
                maxLength={80}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="prof-email">Email Akun</label>
              <input
                id="prof-email"
                type="email"
                value={userEmail}
                readOnly
                disabled
              />
              <span className="muted-xs">Email mengikuti akun yang digunakan untuk masuk.</span>
            </div>
          </div>
        </section>

        <section className="card ws-card" aria-labelledby="profil-apotek-title">
          <div className="section-card-head">
            <Building2 size={19} aria-hidden="true" />
            <div>
              <h2 id="profil-apotek-title">Identitas Apotek / Instansi</h2>
              <p className="muted-sm">
                Nama ini akan tampil di header ruang kerja sebagai identitas layanan Anda.
              </p>
            </div>
          </div>

          <div className="stack-md">
            <div className="field">
              <label htmlFor="prof-instansi">Nama Apotek / Instansi *</label>
              <input
                id="prof-instansi"
                type="text"
                placeholder="Contoh: Apotek Sehat Mandiri"
                value={namaInstansi}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setNamaInstansi(e.target.value);
                }}
                maxLength={140}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="prof-telp">Nomor Telepon Apotek *</label>
              <input
                id="prof-telp"
                type="tel"
                placeholder="Contoh: (0341) 123456 / 0812..."
                value={teleponInstansi}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setTeleponInstansi(e.target.value);
                }}
                maxLength={40}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="prof-alamat">Alamat Apotek / Instansi *</label>
              <textarea
                id="prof-alamat"
                rows={3}
                placeholder="Jalan, kecamatan, kota/kabupaten"
                value={alamatInstansi}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setAlamatInstansi(e.target.value);
                }}
                maxLength={240}
                required
              />
            </div>
          </div>
        </section>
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

      <div className="save-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <Save size={16} aria-hidden="true" />
          <span>
            {saving
              ? 'Menyimpan…'
              : onboardingMode
                ? 'Simpan & Masuk Ruang Kerja'
                : 'Simpan Perubahan Profil'}
          </span>
        </button>

        {onboardingMode && onSignOut && (
          <button type="button" className="btn btn-outline" onClick={onSignOut}>
            <LogOut size={16} aria-hidden="true" />
            <span>Keluar Akun</span>
          </button>
        )}
      </div>
    </form>
  );

  if (onboardingMode) {
    return (
      <main className="onboarding-page" id="konten-utama">
        <div className="container onboarding-wrap">
          <div className="onboarding-head">
            <span className="patient-brand">SuaraEtiket</span>
            <h1>Lengkapi Profil Apotek Anda</h1>
            <p className="lead-text">
              Satu langkah singkat sebelum mulai menggunakan ruang kerja. Nama apotek dan apoteker
              akan tampil pada bagian atas halaman Anda.
            </p>
          </div>
          {formContent}
        </div>
      </main>
    );
  }

  return formContent;
}
