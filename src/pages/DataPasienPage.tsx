import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Square,
  Trash2,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { createVerifiedEtiket } from '../lib/supabase';
import { deletePasien, upsertPasien } from '../lib/pasienService';
import {
  checkAudioAvailable,
  createChainedAudioController,
  isBrowserVoiceSupported,
  speakWithBrowserVoice,
  stopBrowserVoice,
} from '../lib/audioPlayer';
import {
  BAHASA_AKTIF,
  BAHASA_LABEL,
  formatJenisKelamin,
  formatUsia,
  getAturanText,
  getItemAudioUrl,
  maskNik,
  normalizeInstansiKey,
  parseWaktuList,
  type AturanPakai,
  type BahasaKode,
  type Etiket,
  type JenisKelamin,
  type NotifikasiKategori,
  type Obat,
  type Pasien,
} from '../types';
import { CloudIcon, MoonIcon, SunIcon, WaktuMakanBadge } from '../components/MedicalIcons';
import { LabelSticker } from '../components/LabelSticker';
import { StickerPrintActions } from '../components/StickerPrintActions';

interface DataPasienPageProps {
  pasienList: Pasien[];
  pasienLoading: boolean;
  pasienError: string;
  pasienSource: 'supabase' | 'local';
  etikets: Etiket[];
  obatList: Obat[];
  aturanList: AturanPakai[];
  faskesId: string;
  userId: string;
  namaInstansi: string;
  defaultBahasa: BahasaKode;
  showTicketCodeOnSticker: boolean;
  onRefreshPasien: () => Promise<void>;
  onRefreshEtikets: () => Promise<void>;
  onToggleEtiketAktif: (item: Etiket) => Promise<void>;
  onNotify: (input: {
    kategori: NotifikasiKategori;
    judul: string;
    pesan: string;
    tone: 'success' | 'error' | 'info';
  }) => void;
}

interface PasienFormState {
  nama_lengkap: string;
  nama_panggilan: string;
  nik: string;
  no_rm: string;
  tanggal_lahir: string;
  jenis_kelamin: JenisKelamin;
  telepon: string;
  alamat: string;
  riwayat_alergi: string;
  catatan_medis: string;
}

const EMPTY_FORM: PasienFormState = {
  nama_lengkap: '',
  nama_panggilan: '',
  nik: '',
  no_rm: '',
  tanggal_lahir: '',
  jenis_kelamin: '',
  telepon: '',
  alamat: '',
  riwayat_alergi: '',
  catatan_medis: '',
};

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatDateId(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${dt.getDate()} ${MONTH_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
}

export function DataPasienPage({
  pasienList,
  pasienLoading,
  pasienError,
  pasienSource,
  etikets,
  obatList,
  aturanList,
  faskesId,
  userId,
  namaInstansi,
  defaultBahasa,
  showTicketCodeOnSticker,
  onRefreshPasien,
  onRefreshEtikets,
  onToggleEtiketAktif,
  onNotify,
}: DataPasienPageProps) {
  const instansiKey = normalizeInstansiKey(namaInstansi);
  const draftKey = `suaraetiket_draft_pasien_${instansiKey || 'default'}`;

  const activeObatList = useMemo(() => obatList.filter((o) => o.aktif), [obatList]);
  const activeAturanList = useMemo(
    () => aturanList.filter((a) => a.aktif !== false),
    [aturanList]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [allergyFilter, setAllergyFilter] = useState<'all' | 'has_allergy'>('all');
  const [selectedPasienId, setSelectedPasienId] = useState<string | null>(null);
  const [showFullNik, setShowFullNik] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingPasien, setEditingPasien] = useState<Pasien | null>(null);
  const [form, setForm] = useState<PasienFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [formSaving, setFormSaving] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<Pasien | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [addDrugOpen, setAddDrugOpen] = useState(false);
  const [drugObatId, setDrugObatId] = useState(activeObatList[0]?.id ?? '');
  const [drugAturanId, setDrugAturanId] = useState(activeAturanList[0]?.id ?? '');
  const [drugBahasa, setDrugBahasa] = useState<BahasaKode>(defaultBahasa);
  const [aturanAudioPlayed, setAturanAudioPlayed] = useState(false);
  const [playedViaBrowser, setPlayedViaBrowser] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingSource, setPlayingSource] = useState<'mp3' | 'browser' | null>(null);
  const [audioClipStatus, setAudioClipStatus] = useState<'checking' | 'ready' | 'missing'>('checking');
  const [audioError, setAudioError] = useState('');
  const [browserVoiceNote, setBrowserVoiceNote] = useState('');
  const [verifiedChecked, setVerifiedChecked] = useState(false);
  const [drugSaving, setDrugSaving] = useState(false);
  const [createdEtiket, setCreatedEtiket] = useState<Etiket | null>(null);

  const [previewEtiket, setPreviewEtiket] = useState<Etiket | null>(null);

  const audioCtrlRef = useRef(createChainedAudioController());
  const browserVoiceReady = isBrowserVoiceSupported();

  useEffect(() => {
    const ctrl = audioCtrlRef.current;
    return () => {
      ctrl.stop();
      stopBrowserVoice();
    };
  }, []);

  useEffect(() => {
    setDrugBahasa(defaultBahasa);
  }, [defaultBahasa]);

  useEffect(() => {
    if (activeObatList.length > 0 && !activeObatList.some((o) => o.id === drugObatId)) {
      setDrugObatId(activeObatList[0].id);
    }
  }, [activeObatList, drugObatId]);

  useEffect(() => {
    if (activeAturanList.length > 0 && !activeAturanList.some((a) => a.id === drugAturanId)) {
      setDrugAturanId(activeAturanList[0].id);
    }
  }, [activeAturanList, drugAturanId]);

  useEffect(() => {
    if (!formOpen || editingPasien) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(form));
    } catch {
    }
  }, [form, formOpen, editingPasien, draftKey]);

  const selectedPasien = useMemo(
    () => (selectedPasienId ? pasienList.find((p) => p.id === selectedPasienId) ?? null : null),
    [pasienList, selectedPasienId]
  );

  const etiketCountByPasien = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of etikets) {
      if (!e.pasien_id) continue;
      counts.set(e.pasien_id, (counts.get(e.pasien_id) ?? 0) + 1);
    }
    return counts;
  }, [etikets]);

  const filteredPasien = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pasienList.filter((p) => {
      if (allergyFilter === 'has_allergy' && !p.riwayat_alergi.trim()) return false;
      if (!q) return true;
      const hay = [
        p.nama_lengkap,
        p.nama_panggilan,
        p.nik,
        p.no_rm,
        p.telepon,
        p.riwayat_alergi,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [pasienList, searchQuery, allergyFilter]);

  const selectedPasienEtikets = useMemo(() => {
    if (!selectedPasien) return [];
    return etikets
      .filter((e) => e.pasien_id === selectedPasien.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [etikets, selectedPasien]);

  const drugObat = useMemo(
    () => activeObatList.find((o) => o.id === drugObatId) ?? activeObatList[0],
    [activeObatList, drugObatId]
  );
  const drugAturan = useMemo(
    () => activeAturanList.find((a) => a.id === drugAturanId) ?? activeAturanList[0],
    [activeAturanList, drugAturanId]
  );

  useEffect(() => {
    if (!addDrugOpen || !drugAturan) return;
    let cancelled = false;
    setAudioClipStatus('checking');
    checkAudioAvailable(getItemAudioUrl(drugAturan, drugBahasa)).then((ok) => {
      if (!cancelled) setAudioClipStatus(ok ? 'ready' : 'missing');
    });
    return () => {
      cancelled = true;
    };
  }, [addDrugOpen, drugAturan, drugBahasa]);

  function stopAudio() {
    audioCtrlRef.current.stop();
    stopBrowserVoice();
    setIsPlaying(false);
    setPlayingSource(null);
  }

  function resetDrugGate() {
    stopAudio();
    setAturanAudioPlayed(false);
    setPlayedViaBrowser(false);
    setVerifiedChecked(false);
    setAudioError('');
    setBrowserVoiceNote('');
  }

  function openCreateModal() {
    setEditingPasien(null);
    setFormError('');
    try {
      const savedDraft = sessionStorage.getItem(draftKey);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        setForm({ ...EMPTY_FORM, ...parsed });
      } else {
        setForm(EMPTY_FORM);
      }
    } catch {
      setForm(EMPTY_FORM);
    }
    setFormOpen(true);
  }

  function openEditModal(pasien: Pasien) {
    setEditingPasien(pasien);
    setFormError('');
    setForm({
      nama_lengkap: pasien.nama_lengkap,
      nama_panggilan: pasien.nama_panggilan,
      nik: pasien.nik,
      no_rm: pasien.no_rm,
      tanggal_lahir: pasien.tanggal_lahir,
      jenis_kelamin: pasien.jenis_kelamin,
      telepon: pasien.telepon,
      alamat: pasien.alamat,
      riwayat_alergi: pasien.riwayat_alergi,
      catatan_medis: pasien.catatan_medis,
    });
    setFormOpen(true);
  }

  function closeFormModal(clearDraft = false) {
    if (clearDraft && !editingPasien) {
      try {
        sessionStorage.removeItem(draftKey);
      } catch {
      }
    }
    setFormOpen(false);
    setFormError('');
  }

  async function handleSavePasien(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormSaving(true);
    try {
      const { item, source } = await upsertPasien({
        id: editingPasien?.id,
        nama_instansi: namaInstansi,
        ...form,
        dibuat_oleh: editingPasien?.dibuat_oleh || userId,
      });

      if (!editingPasien) {
        try {
          sessionStorage.removeItem(draftKey);
        } catch {
        }
      }

      await onRefreshPasien();
      setFormOpen(false);
      setSelectedPasienId(item.id);
      onNotify({
        kategori: 'sistem',
        judul: editingPasien ? 'Data pasien diperbarui' : 'Pasien baru ditambahkan',
        pesan:
          source === 'local'
            ? `${item.nama_lengkap} (${item.no_rm}) disimpan sementara di perangkat ini.`
            : `${item.nama_lengkap} (${item.no_rm}) tersimpan dan dapat diakses tim apotek Anda.`,
        tone: 'success',
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data pasien.');
    } finally {
      setFormSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deletePasien(pendingDelete.id, namaInstansi);
      if (selectedPasienId === pendingDelete.id) {
        setSelectedPasienId(null);
      }
      await onRefreshPasien();
      onNotify({
        kategori: 'sistem',
        judul: 'Data pasien dihapus',
        pesan: `Profil ${pendingDelete.nama_lengkap} (${pendingDelete.no_rm}) telah dihapus.`,
        tone: 'info',
      });
      setPendingDelete(null);
    } catch (err) {
      onNotify({
        kategori: 'sistem',
        judul: 'Gagal menghapus data pasien',
        pesan: err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus.',
        tone: 'error',
      });
    } finally {
      setDeleting(false);
    }
  }

  function openAddDrugModal() {
    resetDrugGate();
    setCreatedEtiket(null);
    setAddDrugOpen(true);
  }

  function closeAddDrugModal() {
    stopAudio();
    setAddDrugOpen(false);
    setCreatedEtiket(null);
  }

  function handlePlayAturanMp3() {
    if (!drugAturan) return;
    stopBrowserVoice();
    setAudioError('');
    setBrowserVoiceNote('');
    setIsPlaying(true);
    setPlayingSource('mp3');
    audioCtrlRef.current.playSingle(getItemAudioUrl(drugAturan, drugBahasa), {
      onEnd: () => {
        setIsPlaying(false);
        setPlayingSource(null);
        setAturanAudioPlayed(true);
        setPlayedViaBrowser(false);
      },
      onError: () => {
        setIsPlaying(false);
        setPlayingSource(null);
        setAudioClipStatus('missing');
        setAudioError(
          browserVoiceReady
            ? `File MP3 ${BAHASA_LABEL[drugBahasa]} belum tersedia. Gunakan tombol Suara Browser di samping.`
            : `Audio MP3 ${BAHASA_LABEL[drugBahasa]} belum tersedia untuk aturan ini.`
        );
      },
    });
  }

  function handlePlayBrowserVoice() {
    if (!drugAturan) return;
    stopAudio();
    setAudioError('');
    setBrowserVoiceNote('');
    const text = getAturanText(drugAturan, drugBahasa);
    const started = speakWithBrowserVoice(text, drugBahasa, {
      onStart: ({ usedFallbackLocale }) => {
        setIsPlaying(true);
        setPlayingSource('browser');
        setBrowserVoiceNote(
          usedFallbackLocale
            ? 'Memutar dengan suara perangkat (bahasa Indonesia).'
            : 'Memutar dengan suara perangkat.'
        );
      },
      onEnd: () => {
        setIsPlaying(false);
        setPlayingSource(null);
        setAturanAudioPlayed(true);
        setPlayedViaBrowser(true);
      },
      onError: (msg) => {
        setIsPlaying(false);
        setPlayingSource(null);
        setAudioError(msg);
      },
    });
    if (!started) {
      setIsPlaying(false);
      setPlayingSource(null);
    }
  }

  async function handleSavePatientEtiket() {
    if (!selectedPasien || !drugObat || !drugAturan || !aturanAudioPlayed || !verifiedChecked) {
      return;
    }
    setDrugSaving(true);
    try {
      const publicNick = selectedPasien.nama_panggilan.trim() || null;
      const created = await createVerifiedEtiket({
        faskes_id: faskesId,
        obat_id: drugObat.id,
        aturan_id: drugAturan.id,
        bahasa: drugBahasa,
        dibuat_oleh: userId,
        pasien_id: selectedPasien.id,
        nama_panggilan_publik: publicNick,
      });
      setCreatedEtiket(created);
      await onRefreshEtikets();
      onNotify({
        kategori: 'etiket',
        judul: 'Obat & QR pasien tersimpan',
        pesan: `${drugObat.nama} ${drugObat.dosis} ditautkan ke ${selectedPasien.nama_lengkap}.`,
        tone: 'success',
      });
    } catch (err) {
      onNotify({
        kategori: 'etiket',
        judul: 'Gagal membuat etiket pasien',
        pesan: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan etiket.',
        tone: 'error',
      });
    } finally {
      setDrugSaving(false);
    }
  }

  const totalAllergyCount = useMemo(
    () => pasienList.filter((p) => p.riwayat_alergi.trim()).length,
    [pasienList]
  );

  if (selectedPasien) {
    const usiaText = formatUsia(selectedPasien.tanggal_lahir);
    const jkText = formatJenisKelamin(selectedPasien.jenis_kelamin);
    const hasAllergy = Boolean(selectedPasien.riwayat_alergi.trim());

    const previewObat = previewEtiket
      ? obatList.find((o) => o.id === previewEtiket.obat_id)
      : undefined;
    const previewAturan = previewEtiket
      ? aturanList.find((a) => a.id === previewEtiket.aturan_id)
      : undefined;
    const previewUrl = previewEtiket
      ? `${window.location.origin}/#/e/${encodeURIComponent(previewEtiket.token)}`
      : '';

    const createdObat = createdEtiket
      ? obatList.find((o) => o.id === createdEtiket.obat_id) ?? drugObat
      : drugObat;
    const createdAturan = createdEtiket
      ? aturanList.find((a) => a.id === createdEtiket.aturan_id) ?? drugAturan
      : drugAturan;
    const createdUrl = createdEtiket
      ? `${window.location.origin}/#/e/${encodeURIComponent(createdEtiket.token)}`
      : '';

    return (
      <div className="stack-lg">
        <div className="patient-detail-topbar no-print">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setSelectedPasienId(null);
              setShowFullNik(false);
            }}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Kembali ke Data Pasien</span>
          </button>

          <div className="patient-detail-actions">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => openEditModal(selectedPasien)}
            >
              <Pencil size={15} aria-hidden="true" />
              <span>Edit Profil</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={openAddDrugModal}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Tambah Obat &amp; Aturan</span>
            </button>
          </div>
        </div>

        <section className="card ws-card no-print" aria-labelledby="patient-detail-name">
          <div className="patient-profile-head">
            <div>
              <h2 id="patient-detail-name">{selectedPasien.nama_lengkap}</h2>
              <p className="muted-sm patient-meta-line">
                <span className="mono">{selectedPasien.no_rm}</span>
                <span>·</span>
                <span>{jkText}</span>
                <span>·</span>
                <span className="tabular-nums">{usiaText}</span>
                {selectedPasien.nama_panggilan && (
                  <>
                    <span>·</span>
                    <span>Sapaan QR: {selectedPasien.nama_panggilan}</span>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() => setPendingDelete(selectedPasien)}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>Hapus</span>
            </button>
          </div>

          {hasAllergy && (
            <div className="patient-allergy-banner" role="alert">
              <AlertTriangle size={18} aria-hidden="true" />
              <div>
                <strong>Riwayat Alergi Obat</strong>
                <p>{selectedPasien.riwayat_alergi}</p>
              </div>
            </div>
          )}

          <dl className="patient-record-grid">
            <div className="patient-record-cell">
              <dt>NIK</dt>
              <dd className="patient-nik-row">
                <span className="mono tabular-nums">
                  {showFullNik ? selectedPasien.nik : maskNik(selectedPasien.nik)}
                </span>
                <button
                  type="button"
                  className="btn-link-inline"
                  aria-label={showFullNik ? 'Sembunyikan NIK lengkap' : 'Tampilkan NIK lengkap'}
                  onClick={() => setShowFullNik((v) => !v)}
                >
                  {showFullNik ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{showFullNik ? 'Tutup' : 'Lihat'}</span>
                </button>
              </dd>
            </div>

            <div className="patient-record-cell">
              <dt>Nomor Rekam Medis</dt>
              <dd className="mono tabular-nums">{selectedPasien.no_rm}</dd>
            </div>

            <div className="patient-record-cell">
              <dt>Tanggal Lahir &amp; Usia</dt>
              <dd className="tabular-nums">
                {selectedPasien.tanggal_lahir
                  ? `${formatDateId(selectedPasien.tanggal_lahir)} (${usiaText})`
                  : '—'}
              </dd>
            </div>

            <div className="patient-record-cell">
              <dt>Nomor Telepon</dt>
              <dd className="tabular-nums">{selectedPasien.telepon || '—'}</dd>
            </div>

            <div className="patient-record-cell is-wide">
              <dt>Alamat</dt>
              <dd>{selectedPasien.alamat || '—'}</dd>
            </div>

            <div className="patient-record-cell is-wide">
              <dt>Catatan Medis</dt>
              <dd>{selectedPasien.catatan_medis || 'Tidak ada catatan medis khusus.'}</dd>
            </div>
          </dl>

          <p className="field-hint">
            Privasi terjaga: NIK, No. RM, telepon, alamat, alergi, dan catatan medis tidak pernah
            masuk ke tautan QR maupun layar publik pasien.
            {selectedPasien.nama_panggilan
              ? ` Hanya nama panggilan "${selectedPasien.nama_panggilan}" yang ditampilkan di halaman QR.`
              : ' Anda belum mengisi nama panggilan sehingga halaman QR tidak menampilkan nama.'}
          </p>
        </section>

        <section className="card ws-card no-print" aria-labelledby="patient-meds-title">
          <div className="panel-title-row">
            <div>
              <h2 id="patient-meds-title">
                Obat &amp; Aturan Pakai Pasien ({selectedPasienEtikets.length})
              </h2>
              <p className="muted-sm">
                Seluruh etiket QR yang sudah diverifikasi apoteker untuk pasien ini.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={openAddDrugModal}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Tambah Obat</span>
            </button>
          </div>

          {selectedPasienEtikets.length === 0 ? (
            <div className="chart-empty empty-state" style={{ marginTop: '0.9rem' }}>
              <p>Belum ada obat atau aturan pakai yang ditambahkan untuk pasien ini.</p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openAddDrugModal}
              >
                Tambah Obat &amp; Aturan Pertama
              </button>
            </div>
          ) : (
            <div className="table-wrap" style={{ marginTop: '0.9rem' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Obat</th>
                    <th>Aturan Pakai</th>
                    <th>Bahasa</th>
                    <th>Tanggal</th>
                    <th>Status</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedPasienEtikets.map((item) => {
                    const o = obatList.find((x) => x.id === item.obat_id);
                    const a = aturanList.find((x) => x.id === item.aturan_id);
                    return (
                      <tr key={item.token}>
                        <td>
                          <strong>{o ? `${o.nama} ${o.dosis}` : item.obat_id}</strong>
                          {o?.bentuk && <div className="muted-xs">{o.bentuk}</div>}
                        </td>
                        <td>
                          {a ? (
                            <>
                              <strong className="tabular-nums">{a.frekuensi}</strong> · {a.waktu_makan}{' '}
                              makan
                            </>
                          ) : (
                            item.aturan_id
                          )}
                        </td>
                        <td>{BAHASA_LABEL[item.bahasa]}</td>
                        <td className="nowrap muted-xs tabular-nums">
                          {formatDateId(item.created_at)}
                        </td>
                        <td>
                          <span className={item.aktif ? 'status-ok' : 'status-off'}>
                            {item.aktif ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="text-right row-actions">
                          <button
                            type="button"
                            className="btn-link-inline"
                            onClick={() => setPreviewEtiket(item)}
                          >
                            <QrCode size={14} aria-hidden="true" />
                            <span>Cetak QR</span>
                          </button>
                          {item.aktif && (
                            <a className="btn-link-inline" href={`#/e/${item.token}`}>
                              Halaman QR
                            </a>
                          )}
                          <button
                            type="button"
                            className={`btn-link-inline ${item.aktif ? 'btn-link-danger' : ''}`}
                            onClick={() => onToggleEtiketAktif(item)}
                          >
                            {item.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {addDrugOpen && (
          <div
            className="qr-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-drug-modal-title"
            onClick={closeAddDrugModal}
          >
            <div className="qr-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
              <div className="qr-modal-head no-print">
                <div>
                  <h2 id="add-drug-modal-title">
                    {createdEtiket ? 'Stiker QR Obat Siap Dicetak' : 'Tambah Obat & Aturan Pakai'}
                  </h2>
                  <p className="muted-xs">
                    Pasien: <strong>{selectedPasien.nama_lengkap}</strong> ·{' '}
                    <span className="mono">{selectedPasien.no_rm}</span>
                  </p>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  aria-label="Tutup modal obat pasien"
                  onClick={closeAddDrugModal}
                >
                  <X size={18} />
                </button>
              </div>

              {createdEtiket && createdObat && createdAturan ? (
                <>
                  <div className="print-target">
                    <LabelSticker
                      url={createdUrl}
                      obat={createdObat}
                      aturan={createdAturan}
                      bahasa={createdEtiket.bahasa}
                      token={createdEtiket.token}
                      showTicketCode={showTicketCodeOnSticker}
                      namaPanggilan={createdEtiket.nama_panggilan_publik}
                    />
                  </div>
                  <StickerPrintActions
                    compact
                    sticker={{
                      url: createdUrl,
                      obat: createdObat,
                      aturan: createdAturan,
                      bahasa: createdEtiket.bahasa,
                      token: createdEtiket.token,
                      showTicketCode: showTicketCodeOnSticker,
                      namaPanggilan: createdEtiket.nama_panggilan_publik,
                    }}
                    patientHref={`#/e/${createdEtiket.token}`}
                    onStatus={(tone, title, message) =>
                      onNotify({ kategori: 'etiket', judul: title, pesan: message || '', tone })
                    }
                  />
                  <div className="modal-foot-row no-print">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setCreatedEtiket(null);
                        resetDrugGate();
                      }}
                    >
                      Tambah Obat Lain
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={closeAddDrugModal}
                    >
                      Selesai
                    </button>
                  </div>
                </>
              ) : !drugObat || !drugAturan ? (
                <p className="muted-sm">
                  Tambahkan minimal satu obat dan satu aturan pakai terlebih dahulu di menu katalog.
                </p>
              ) : (
                <div className="stack-md">
                  {hasAllergy && (
                    <div className="patient-allergy-banner" role="alert">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <div>
                        <strong>Perhatian Alergi:</strong> {selectedPasien.riwayat_alergi}
                      </div>
                    </div>
                  )}

                  <div className="form-grid-3">
                    <div className="field">
                      <label htmlFor="pd-obat">Obat</label>
                      <select
                        id="pd-obat"
                        value={drugObatId}
                        onChange={(e) => {
                          setDrugObatId(e.target.value);
                          resetDrugGate();
                        }}
                      >
                        {activeObatList.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.id} — {o.nama} {o.dosis}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor="pd-aturan">Aturan Pakai</label>
                      <select
                        id="pd-aturan"
                        value={drugAturanId}
                        onChange={(e) => {
                          setDrugAturanId(e.target.value);
                          resetDrugGate();
                        }}
                      >
                        {activeAturanList.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.id} — {a.frekuensi} ({a.waktu_makan} makan)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor="pd-bahasa">Bahasa Audio</label>
                      <select
                        id="pd-bahasa"
                        value={drugBahasa}
                        onChange={(e) => {
                          setDrugBahasa(e.target.value as BahasaKode);
                          resetDrugGate();
                        }}
                      >
                        {BAHASA_AKTIF.map((b) => (
                          <option key={b.kode} value={b.kode}>
                            {b.ringkas}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="preview-box">
                    <div className="preview-head">
                      <strong>
                        {drugObat.nama} {drugObat.dosis} ({drugObat.bentuk})
                      </strong>
                      <WaktuMakanBadge waktu={drugAturan.waktu_makan} />
                    </div>
                    <div className="time-icons-row">
                      {(() => {
                        const list = parseWaktuList(drugAturan);
                        return (
                          <>
                            <div className={`time-slot ${list.includes('pagi') ? 'is-on is-pagi' : ''}`}>
                              <SunIcon className="icon-md" />
                              <span>Pagi</span>
                            </div>
                            <div className={`time-slot ${list.includes('siang') ? 'is-on is-siang' : ''}`}>
                              <CloudIcon className="icon-md" />
                              <span>Siang</span>
                            </div>
                            <div className={`time-slot ${list.includes('malam') ? 'is-on is-malam' : ''}`}>
                              <MoonIcon className="icon-md" />
                              <span>Malam</span>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                    <p className="script-regional">{getAturanText(drugAturan, drugBahasa)}</p>
                  </div>

                  <div
                    className={`audio-step ${
                      aturanAudioPlayed ? 'is-done' : audioClipStatus === 'missing' ? 'is-missing' : ''
                    }`}
                  >
                    <div className="audio-single-row">
                      <div>
                        <strong>
                          Verifikasi Audio · {BAHASA_LABEL[drugBahasa]}
                        </strong>
                        <span className="muted-xs">
                          {aturanAudioPlayed
                            ? playedViaBrowser
                              ? 'Sudah didengarkan (suara perangkat)'
                              : 'Sudah didengarkan'
                            : audioClipStatus === 'checking'
                              ? 'Memeriksa audio…'
                              : audioClipStatus === 'ready'
                                ? 'Audio MP3 siap diputar'
                                : browserVoiceReady
                                  ? 'MP3 belum tersedia — pakai Suara Browser'
                                  : 'Audio belum tersedia'}
                        </span>
                      </div>
                      <div className="audio-toolbar">
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          onClick={isPlaying && playingSource === 'mp3' ? stopAudio : handlePlayAturanMp3}
                        >
                          {isPlaying && playingSource === 'mp3' ? (
                            <Square size={13} aria-hidden="true" />
                          ) : (
                            <Play size={13} aria-hidden="true" />
                          )}
                          <span>{isPlaying && playingSource === 'mp3' ? 'Berhenti' : 'Putar MP3'}</span>
                        </button>
                        {browserVoiceReady && (
                          <button
                            type="button"
                            className="btn btn-outline btn-xs"
                            onClick={
                              isPlaying && playingSource === 'browser' ? stopAudio : handlePlayBrowserVoice
                            }
                          >
                            {isPlaying && playingSource === 'browser' ? (
                              <Square size={13} aria-hidden="true" />
                            ) : (
                              <Volume2 size={13} aria-hidden="true" />
                            )}
                            <span>
                              {isPlaying && playingSource === 'browser' ? 'Berhenti' : 'Suara Browser'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {browserVoiceNote && <div className="alert-status">{browserVoiceNote}</div>}
                  {audioError && <div className="alert-danger">{audioError}</div>}

                  <label className={`verify-checkbox ${!aturanAudioPlayed ? 'is-locked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={verifiedChecked}
                      disabled={!aturanAudioPlayed}
                      onChange={(e) => setVerifiedChecked(e.target.checked)}
                    />
                    <span>
                      Saya sudah memeriksa obat, dosis, riwayat alergi, dan audio aturan pakai{' '}
                      {BAHASA_LABEL[drugBahasa]} sesuai resep.
                    </span>
                  </label>

                  <div className="modal-foot-row">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={closeAddDrugModal}
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!aturanAudioPlayed || !verifiedChecked || drugSaving}
                      onClick={handleSavePatientEtiket}
                    >
                      {drugSaving ? 'Menyimpan…' : 'Simpan & Terbitkan QR Pasien'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {previewEtiket && (
          <div
            className="qr-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="patient-qr-preview-title"
            onClick={() => setPreviewEtiket(null)}
          >
            <div className="qr-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
              <div className="qr-modal-head no-print">
                <div>
                  <h2 id="patient-qr-preview-title">Cetak Stiker QR 50×30 mm</h2>
                  <p className="muted-xs mono">#{previewEtiket.token.slice(0, 12)}</p>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  aria-label="Tutup pratinjau QR"
                  onClick={() => setPreviewEtiket(null)}
                >
                  <X size={18} />
                </button>
              </div>
              {previewObat && previewAturan ? (
                <>
                  <div className="print-target">
                    <LabelSticker
                      url={previewUrl}
                      obat={previewObat}
                      aturan={previewAturan}
                      bahasa={previewEtiket.bahasa}
                      token={previewEtiket.token}
                      showTicketCode={showTicketCodeOnSticker}
                      namaPanggilan={
                        previewEtiket.nama_panggilan_publik ?? selectedPasien.nama_panggilan
                      }
                    />
                  </div>
                  <StickerPrintActions
                    compact
                    sticker={{
                      url: previewUrl,
                      obat: previewObat,
                      aturan: previewAturan,
                      bahasa: previewEtiket.bahasa,
                      token: previewEtiket.token,
                      showTicketCode: showTicketCodeOnSticker,
                      namaPanggilan:
                        previewEtiket.nama_panggilan_publik ?? selectedPasien.nama_panggilan,
                    }}
                    patientHref={`#/e/${previewEtiket.token}`}
                    onStatus={(tone, title, message) =>
                      onNotify({ kategori: 'etiket', judul: title, pesan: message || '', tone })
                    }
                  />
                </>
              ) : (
                <p className="muted-sm">Detail obat atau aturan sudah tidak tersedia.</p>
              )}
            </div>
          </div>
        )}

        {renderFormModal()}
        {renderDeleteModal()}
      </div>
    );
  }

  function renderFormModal() {
    if (!formOpen) return null;
    return (
      <div
        className="qr-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pasien-form-title"
        onClick={() => closeFormModal(false)}
      >
        <div className="qr-modal-card is-wide pasien-modal-scroll" onClick={(e) => e.stopPropagation()}>
          <div className="qr-modal-head">
            <div>
              <h2 id="pasien-form-title">
                {editingPasien ? 'Edit Data Pasien' : 'Tambah Pasien Baru'}
              </h2>
              <p className="muted-xs">
                Data ini berbagi hanya untuk tim apoteker di <strong>{namaInstansi || 'apotek Anda'}</strong>.
              </p>
            </div>
            <button
              type="button"
              className="modal-close-btn"
              aria-label="Tutup form pasien"
              onClick={() => closeFormModal(false)}
            >
              <X size={18} />
            </button>
          </div>

          <form className="stack-md" onSubmit={handleSavePasien}>
            <div className="form-section-label">Identitas Pasien</div>
            <div className="form-pair">
              <div className="field">
                <label htmlFor="ps-nama">Nama Lengkap *</label>
                <input
                  id="ps-nama"
                  type="text"
                  required
                  value={form.nama_lengkap}
                  onChange={(e) => setForm((f) => ({ ...f, nama_lengkap: e.target.value }))}
                  placeholder="Contoh: Siti Aminah"
                />
              </div>

              <div className="field">
                <label htmlFor="ps-panggilan">Nama Panggilan (tampil di halaman QR)</label>
                <input
                  id="ps-panggilan"
                  type="text"
                  maxLength={40}
                  value={form.nama_panggilan}
                  onChange={(e) => setForm((f) => ({ ...f, nama_panggilan: e.target.value }))}
                  placeholder="Contoh: Ibu Siti"
                />
              </div>
            </div>

            <div className="form-pair">
              <div className="field">
                <label htmlFor="ps-nik">NIK (16 digit angka) *</label>
                <input
                  id="ps-nik"
                  className="mono tabular-nums"
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  required
                  value={form.nik}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nik: e.target.value.replace(/\D/g, '').slice(0, 16) }))
                  }
                  placeholder="3573012345678901"
                />
              </div>

              <div className="field">
                <label htmlFor="ps-norm">Nomor Rekam Medis (No. RM) *</label>
                <input
                  id="ps-norm"
                  className="mono tabular-nums"
                  type="text"
                  required
                  value={form.no_rm}
                  onChange={(e) => setForm((f) => ({ ...f, no_rm: e.target.value }))}
                  placeholder="Contoh: RM-001"
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="field">
                <label htmlFor="ps-dob">Tanggal Lahir</label>
                <input
                  id="ps-dob"
                  type="date"
                  value={form.tanggal_lahir}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setForm((f) => ({ ...f, tanggal_lahir: e.target.value }))}
                />
              </div>

              <div className="field">
                <label htmlFor="ps-jk">Jenis Kelamin</label>
                <select
                  id="ps-jk"
                  value={form.jenis_kelamin}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, jenis_kelamin: e.target.value as JenisKelamin }))
                  }
                >
                  <option value="">Pilih…</option>
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="ps-telp">Nomor Telepon</label>
                <input
                  id="ps-telp"
                  type="tel"
                  value={form.telepon}
                  onChange={(e) => setForm((f) => ({ ...f, telepon: e.target.value }))}
                  placeholder="0812xxxxxxxx"
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="ps-alamat">Alamat Pasien</label>
              <input
                id="ps-alamat"
                type="text"
                value={form.alamat}
                onChange={(e) => setForm((f) => ({ ...f, alamat: e.target.value }))}
                placeholder="Jalan, RT/RW, kelurahan, kota"
              />
            </div>

            <div className="form-section-label">Rekam Medis</div>
            <div className="field">
              <label htmlFor="ps-alergi">Riwayat Alergi Obat</label>
              <input
                id="ps-alergi"
                type="text"
                value={form.riwayat_alergi}
                onChange={(e) => setForm((f) => ({ ...f, riwayat_alergi: e.target.value }))}
                placeholder="Contoh: Alergi Penisilin / Amoksisilin (kosongkan jika tidak ada)"
              />
            </div>

            <div className="field">
              <label htmlFor="ps-catatan">Catatan Medis</label>
              <textarea
                id="ps-catatan"
                rows={3}
                value={form.catatan_medis}
                onChange={(e) => setForm((f) => ({ ...f, catatan_medis: e.target.value }))}
                placeholder="Riwayat penyakit kronis, kondisi khusus, atau instruksi pantauan apoteker"
              />
            </div>

            {formError && (
              <div className="alert-danger" role="alert">
                {formError}
              </div>
            )}

            <div className="modal-foot-row">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => closeFormModal(true)}
                disabled={formSaving}
              >
                Batal
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={formSaving}>
                {formSaving
                  ? 'Menyimpan…'
                  : editingPasien
                    ? 'Simpan Perubahan'
                    : 'Simpan Data Pasien'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  function renderDeleteModal() {
    if (!pendingDelete) return null;
    return (
      <div
        className="qr-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="del-pasien-title"
        onClick={() => !deleting && setPendingDelete(null)}
      >
        <div className="qr-modal-card" onClick={(e) => e.stopPropagation()}>
          <div className="qr-modal-head">
            <h2 id="del-pasien-title">Hapus Data Pasien?</h2>
            <button
              type="button"
              className="modal-close-btn"
              aria-label="Tutup konfirmasi hapus"
              onClick={() => !deleting && setPendingDelete(null)}
            >
              <X size={18} />
            </button>
          </div>
          <p className="muted-sm">
            Profil <strong>{pendingDelete.nama_lengkap}</strong> (
            <span className="mono">{pendingDelete.no_rm}</span>) akan dihapus dari daftar apotek
            Anda. Kode QR yang sudah tercetak tetap aman dan tidak menampilkan data sensitif.
          </p>
          <div className="modal-foot-row">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={deleting}
              onClick={() => setPendingDelete(null)}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              {deleting ? 'Menghapus…' : 'Ya, Hapus Pasien'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <section className="card ws-card no-print" aria-labelledby="pasien-list-title">
        <div className="table-toolbar">
          <div>
            <h2 id="pasien-list-title">Daftar Pasien ({filteredPasien.length})</h2>
            <p className="muted-sm">
              {pasienList.length} pasien terdaftar · {totalAllergyCount} memiliki catatan alergi
              obat · berbagi dalam {namaInstansi || 'apotek Anda'}.
            </p>
          </div>

          <div className="qr-toolbar-controls">
            <div className="search-input-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Cari pasien"
                placeholder="Cari nama, NIK, No. RM, HP…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="segmented-inline" role="group" aria-label="Filter riwayat alergi">
              <button
                type="button"
                className={`seg-btn ${allergyFilter === 'all' ? 'is-active' : ''}`}
                aria-pressed={allergyFilter === 'all'}
                onClick={() => setAllergyFilter('all')}
              >
                Semua
              </button>
              <button
                type="button"
                className={`seg-btn ${allergyFilter === 'has_allergy' ? 'is-active' : ''}`}
                aria-pressed={allergyFilter === 'has_allergy'}
                onClick={() => setAllergyFilter('has_allergy')}
              >
                Punya Alergi
              </button>
            </div>

            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={onRefreshPasien}
              aria-label="Muat ulang daftar pasien"
            >
              <RefreshCw size={13} aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>

            <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
              <UserPlus size={15} aria-hidden="true" />
              <span>Tambah Pasien</span>
            </button>
          </div>
        </div>

        {pasienSource === 'local' && (
          <div className="alert-status" style={{ marginTop: '0.85rem' }}>
            Data pasien saat ini tersimpan sementara di browser perangkat ini. Jalankan skema SQL
            terbaru di Supabase Dashboard agar tersinkron antar perangkat dalam satu apotek.
          </div>
        )}

        {pasienLoading ? (
          <p className="muted-sm" style={{ marginTop: '0.9rem' }}>
            Memuat data pasien…
          </p>
        ) : pasienError ? (
          <div className="alert-danger" role="alert" style={{ marginTop: '0.9rem' }}>
            {pasienError}
          </div>
        ) : pasienList.length === 0 ? (
          <div className="chart-empty empty-state" style={{ marginTop: '1rem' }}>
            <p>
              Belum ada pasien terdaftar di apotek Anda. Tambahkan profil pasien agar obat dan
              aturan pakai dapat disimpan rapi beserta riwayat alerginya.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
              Tambah Pasien Pertama
            </button>
          </div>
        ) : filteredPasien.length === 0 ? (
          <p className="muted-sm" style={{ marginTop: '0.9rem' }}>
            Tidak ada pasien yang sesuai dengan pencarian atau filter.
          </p>
        ) : (
          <div className="table-wrap" style={{ marginTop: '0.9rem' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>No. RM</th>
                  <th>Nama Pasien</th>
                  <th>NIK</th>
                  <th>Usia / JK</th>
                  <th>Obat</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredPasien.map((p) => {
                  const count = etiketCountByPasien.get(p.id) ?? 0;
                  const hasAllergy = Boolean(p.riwayat_alergi.trim());
                  return (
                    <tr key={p.id}>
                      <td className="mono tabular-nums">{p.no_rm}</td>
                      <td>
                        <button
                          type="button"
                          className="patient-name-link"
                          onClick={() => setSelectedPasienId(p.id)}
                        >
                          {p.nama_lengkap}
                        </button>
                        <div className="patient-sub-meta">
                          {p.nama_panggilan && <span>QR: {p.nama_panggilan}</span>}
                          {hasAllergy && (
                            <span className="patient-allergy-text">
                              <AlertTriangle size={12} aria-hidden="true" />
                              Alergi: {p.riwayat_alergi}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="mono tabular-nums nowrap">{maskNik(p.nik)}</td>
                      <td className="nowrap tabular-nums">
                        {formatUsia(p.tanggal_lahir)} · {p.jenis_kelamin || '—'}
                      </td>
                      <td className="tabular-nums nowrap">{count} obat</td>
                      <td className="text-right row-actions">
                        <button
                          type="button"
                          className="btn-link-inline"
                          onClick={() => setSelectedPasienId(p.id)}
                        >
                          Detail &amp; Obat
                        </button>
                        <button
                          type="button"
                          className="btn-link-inline"
                          onClick={() => openEditModal(p)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-link-inline btn-link-danger"
                          onClick={() => setPendingDelete(p)}
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {renderFormModal()}
      {renderDeleteModal()}
    </div>
  );
}
