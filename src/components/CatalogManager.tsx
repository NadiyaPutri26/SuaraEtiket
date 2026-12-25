import { useEffect, useMemo, useState } from 'react';
import { generateCatalogAudioMp3, translateCatalogText } from '../lib/catalogApi';
import {
  readCatalogFilter,
  readObatDraft,
  writeCatalogFilter,
  writeObatDraft,
} from '../lib/clientStorage';
import {
  deleteAturanPakai,
  deleteObat,
  getNextAturanId,
  getNextObatId,
  toggleAturanAktif,
  toggleObatAktif,
  upsertAturanPakai,
  upsertObat,
} from '../lib/supabase';
import {
  BAHASA_AKTIF,
  BAHASA_LABEL,
  buildStandardDosageText,
  hasCloudAudio,
  type AturanPakai,
  type BahasaKode,
  type Obat,
  type WaktuMakan,
} from '../types';

type CatalogKind = 'obat' | 'aturan';
type EntryMode = 'otomatis' | 'manual';

interface LangAudioState {
  text: string;
  base64: string;
  uploadedFile: File | null;
  uploadedPreviewUrl: string;
  existingUrl: string | null;
  sizeBytes: number;
  loading: boolean;
  stale: boolean;
  error: string;
}

interface CatalogManagerProps {
  obatList: Obat[];
  aturanList: AturanPakai[];
  onCatalogChanged: (kind?: CatalogKind, focusId?: string) => Promise<void>;
}

const BENTUK_OPTIONS = [
  'Tablet',
  'Kapsul',
  'Tablet kunyah',
  'Kaplet',
  'Sirup',
  'Suspensi',
  'Tetes',
  'Salep',
];

function createEmptyLangMap(): Record<BahasaKode, LangAudioState> {
  return {
    id: {
      text: '',
      base64: '',
      uploadedFile: null,
      uploadedPreviewUrl: '',
      existingUrl: null,
      sizeBytes: 0,
      loading: false,
      stale: false,
      error: '',
    },
    jv: {
      text: '',
      base64: '',
      uploadedFile: null,
      uploadedPreviewUrl: '',
      existingUrl: null,
      sizeBytes: 0,
      loading: false,
      stale: false,
      error: '',
    },
    su: {
      text: '',
      base64: '',
      uploadedFile: null,
      uploadedPreviewUrl: '',
      existingUrl: null,
      sizeBytes: 0,
      loading: false,
      stale: false,
      error: '',
    },
    mad: {
      text: '',
      base64: '',
      uploadedFile: null,
      uploadedPreviewUrl: '',
      existingUrl: null,
      sizeBytes: 0,
      loading: false,
      stale: false,
      error: '',
    },
  };
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function normalizeFreqPreset(value: string): '1x1' | '2x1' | '3x1' {
  if (value.startsWith('2')) return '2x1';
  if (value.startsWith('1')) return '1x1';
  return '3x1';
}

export function CatalogManager({
  obatList,
  aturanList,
  onCatalogChanged,
}: CatalogManagerProps) {
  const [formKind, setFormKind] = useState<CatalogKind>('obat');
  const [entryMode, setEntryMode] = useState<EntryMode>('otomatis');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>(() => readCatalogFilter());

  // Field Obat (dengan draf ringan di localStorage saat mode tambah baru)
  const initialDraft = useMemo(() => readObatDraft(), []);
  const [obatId, setObatId] = useState<string>(() => initialDraft?.id || getNextObatId(obatList));
  const [obatNama, setObatNama] = useState<string>(() => initialDraft?.nama || '');
  const [obatDosis, setObatDosis] = useState<string>(() => initialDraft?.dosis || '');
  const [obatBentuk, setObatBentuk] = useState<string>(() => initialDraft?.bentuk || 'Tablet');

  // Field Aturan Pakai terstruktur (1x/2x/3x × sebelum/sesudah/saat makan + catatan opsional)
  const [aturanId, setAturanId] = useState<string>(() => getNextAturanId(aturanList));
  const [aturanFrekuensi, setAturanFrekuensi] = useState<'1x1' | '2x1' | '3x1'>('3x1');
  const [aturanWaktuMakan, setAturanWaktuMakan] = useState<WaktuMakan>('sesudah');
  const [aturanCatatan, setAturanCatatan] = useState<string>('');

  const aturanTeksId = useMemo(
    () => buildStandardDosageText(aturanFrekuensi, aturanWaktuMakan, aturanCatatan),
    [aturanFrekuensi, aturanWaktuMakan, aturanCatatan]
  );

  // Audio & terjemahan 4 bahasa (Indonesia, Jawa, Sunda, Madura)
  const [langMap, setLangMap] = useState<Record<BahasaKode, LangAudioState>>(createEmptyLangMap);
  const [translating, setTranslating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [verifiedReviewed, setVerifiedReviewed] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [tableNotice, setTableNotice] = useState('');
  const [tableError, setTableError] = useState('');

  const suggestedObatId = useMemo(() => getNextObatId(obatList), [obatList]);
  const suggestedAturanId = useMemo(() => getNextAturanId(aturanList), [aturanList]);

  // Simpan filter pencarian di localStorage (preferensi UI non-sensitif)
  useEffect(() => {
    writeCatalogFilter(searchQuery);
  }, [searchQuery]);

  // Simpan draf obat baru sementara di localStorage
  useEffect(() => {
    if (formKind === 'obat' && !editingId) {
      writeObatDraft({ id: obatId, nama: obatNama, dosis: obatDosis, bentuk: obatBentuk });
    }
  }, [formKind, editingId, obatId, obatNama, obatDosis, obatBentuk]);

  // Bersihkan Object URL pratinjau manual saat unmount
  useEffect(() => {
    return () => {
      for (const b of BAHASA_AKTIF) {
        const url = langMap[b.kode].uploadedPreviewUrl;
        if (url) URL.revokeObjectURL(url);
      }
    };
  }, [langMap]);

  const activeId = formKind === 'obat' ? obatId : aturanId;
  const isAnyAudioLoading = BAHASA_AKTIF.some((b) => langMap[b.kode].loading);
  const isBusy = translating || isAnyAudioLoading || saving;

  const hasDuplicateId =
    !editingId &&
    (formKind === 'obat'
      ? obatList.some((o) => o.id.toLowerCase() === obatId.trim().toLowerCase())
      : aturanList.some((a) => a.id.toLowerCase() === aturanId.trim().toLowerCase()));

  const filteredObat = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return obatList;
    return obatList.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.nama.toLowerCase().includes(q) ||
        o.dosis.toLowerCase().includes(q) ||
        o.bentuk.toLowerCase().includes(q)
    );
  }, [obatList, searchQuery]);

  const filteredAturan = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return aturanList;
    return aturanList.filter(
      (a) =>
        a.id.toLowerCase().includes(q) ||
        a.teks_id.toLowerCase().includes(q) ||
        a.frekuensi.toLowerCase().includes(q) ||
        a.waktu_makan.toLowerCase().includes(q)
    );
  }, [aturanList, searchQuery]);

  const canSave = useMemo(() => {
    if (isBusy || hasDuplicateId || !activeId.trim()) return false;
    if (formKind === 'obat') {
      if (!obatNama.trim() || !obatDosis.trim() || !obatBentuk.trim()) return false;
    } else {
      if (!aturanTeksId.trim()) return false;
      const hasAllTexts = BAHASA_AKTIF.every((b) => langMap[b.kode].text.trim().length > 0);
      if (!hasAllTexts) return false;
    }

    if (entryMode === 'otomatis') {
      const hasAllAudio = BAHASA_AKTIF.every((b) => {
        const s = langMap[b.kode];
        const hasAudio = Boolean(s.base64 || s.uploadedFile || s.existingUrl);
        return hasAudio && !s.stale && !s.loading;
      });
      return hasAllAudio && verifiedReviewed;
    }

    // Mode manual: apoteker bebas menyimpan dengan file MP3 unggahan sendiri atau audio lama (saat edit)
    return verifiedReviewed;
  }, [
    isBusy,
    hasDuplicateId,
    activeId,
    formKind,
    obatNama,
    obatDosis,
    obatBentuk,
    aturanTeksId,
    langMap,
    entryMode,
    verifiedReviewed,
  ]);

  function resetForm(nextKind: CatalogKind, nextObatList = obatList, nextAturanList = aturanList) {
    setFormKind(nextKind);
    setEditingId(null);
    setObatId(getNextObatId(nextObatList));
    setObatNama('');
    setObatDosis('');
    setObatBentuk('Tablet');
    setAturanId(getNextAturanId(nextAturanList));
    setAturanFrekuensi('3x1');
    setAturanWaktuMakan('sesudah');
    setAturanCatatan('');
    setLangMap(createEmptyLangMap());
    setVerifiedReviewed(false);
    setStatusMsg('');
    setErrorMsg('');
    writeObatDraft({ id: getNextObatId(nextObatList), nama: '', dosis: '', bentuk: 'Tablet' });
  }

  function handleStartEditObat(item: Obat) {
    setFormKind('obat');
    setEditingId(item.id);
    setEntryMode('manual');
    setObatId(item.id);
    setObatNama(item.nama);
    setObatDosis(item.dosis);
    setObatBentuk(item.bentuk);
    setLangMap({
      id: {
        ...createEmptyLangMap().id,
        text: `${item.nama} ${item.dosis}, ${item.bentuk}`,
        existingUrl: item.audio_id_url ?? null,
      },
      jv: {
        ...createEmptyLangMap().jv,
        text: `${item.nama} ${item.dosis}, ${item.bentuk}`,
        existingUrl: item.audio_jv_url ?? null,
      },
      su: {
        ...createEmptyLangMap().su,
        text: `${item.nama} ${item.dosis}, ${item.bentuk}`,
        existingUrl: item.audio_su_url ?? null,
      },
      mad: {
        ...createEmptyLangMap().mad,
        text: `${item.nama} ${item.dosis}, ${item.bentuk}`,
        existingUrl: item.audio_mad_url ?? null,
      },
    });
    setVerifiedReviewed(false);
    setStatusMsg(`Mengubah obat ${item.id} — ${item.nama}.`);
    setErrorMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleStartEditAturan(item: AturanPakai) {
    setFormKind('aturan');
    setEditingId(item.id);
    setEntryMode('manual');
    setAturanId(item.id);
    setAturanFrekuensi(normalizeFreqPreset(item.frekuensi));
    setAturanWaktuMakan(item.waktu_makan);
    setAturanCatatan(item.catatan ?? '');
    setLangMap({
      id: {
        ...createEmptyLangMap().id,
        text: item.teks_id,
        existingUrl: item.audio_id_url ?? null,
      },
      jv: {
        ...createEmptyLangMap().jv,
        text: item.teks_jv,
        existingUrl: item.audio_jv_url ?? null,
      },
      su: {
        ...createEmptyLangMap().su,
        text: item.teks_su,
        existingUrl: item.audio_su_url ?? null,
      },
      mad: {
        ...createEmptyLangMap().mad,
        text: item.teks_mad,
        existingUrl: item.audio_mad_url ?? null,
      },
    });
    setVerifiedReviewed(false);
    setStatusMsg(`Mengubah aturan pakai ${item.id}.`);
    setErrorMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateLangText(kode: BahasaKode, value: string) {
    setVerifiedReviewed(false);
    setLangMap((prev) => ({
      ...prev,
      [kode]: {
        ...prev[kode],
        text: value,
        stale: entryMode === 'otomatis' && Boolean(prev[kode].base64),
        error: '',
      },
    }));
  }

  function handleManualFileChange(kode: BahasaKode, file: File | null) {
    setVerifiedReviewed(false);
    setErrorMsg('');
    if (!file) return;

    const isMp3 =
      file.type === 'audio/mpeg' ||
      file.type === 'audio/mp3' ||
      file.name.toLowerCase().endsWith('.mp3');

    if (!isMp3) {
      setLangMap((prev) => ({
        ...prev,
        [kode]: { ...prev[kode], error: 'Pilih file berformat .mp3.' },
      }));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setLangMap((prev) => ({
        ...prev,
        [kode]: { ...prev[kode], error: 'Ukuran file maksimal 5 MB.' },
      }));
      return;
    }

    setLangMap((prev) => {
      if (prev[kode].uploadedPreviewUrl) {
        URL.revokeObjectURL(prev[kode].uploadedPreviewUrl);
      }
      return {
        ...prev,
        [kode]: {
          ...prev[kode],
          uploadedFile: file,
          uploadedPreviewUrl: URL.createObjectURL(file),
          base64: '',
          sizeBytes: file.size,
          stale: false,
          error: '',
        },
      };
    });
  }

  async function generateSingleAudio(kode: BahasaKode, textOverride?: string): Promise<boolean> {
    const targetText = (textOverride ?? langMap[kode].text).trim();
    if (!targetText) {
      setLangMap((prev) => ({
        ...prev,
        [kode]: { ...prev[kode], error: `Isi teks ${BAHASA_LABEL[kode]} terlebih dahulu.` },
      }));
      return false;
    }

    setVerifiedReviewed(false);
    setLangMap((prev) => ({
      ...prev,
      [kode]: { ...prev[kode], loading: true, error: '' },
    }));

    try {
      const audio = await generateCatalogAudioMp3(kode, targetText);
      setLangMap((prev) => ({
        ...prev,
        [kode]: {
          ...prev[kode],
          text: targetText,
          base64: audio.base64,
          uploadedFile: null,
          uploadedPreviewUrl: '',
          sizeBytes: audio.sizeBytes,
          loading: false,
          stale: false,
          error: '',
        },
      }));
      return true;
    } catch (err) {
      setLangMap((prev) => ({
        ...prev,
        [kode]: {
          ...prev[kode],
          loading: false,
          error: err instanceof Error ? err.message : `Gagal membuat MP3 ${BAHASA_LABEL[kode]}.`,
        },
      }));
      return false;
    }
  }

  async function handleAutoTranslateAndGenerate() {
    setErrorMsg('');
    setStatusMsg('');
    setVerifiedReviewed(false);

    if (!activeId.trim()) {
      setErrorMsg('Kode ID wajib diisi (contoh: 04 atau A5).');
      return;
    }
    if (formKind === 'obat' && (!obatNama.trim() || !obatDosis.trim() || !obatBentuk.trim())) {
      setErrorMsg('Lengkapi nama obat, dosis, dan bentuk sediaan terlebih dahulu.');
      return;
    }

    setTranslating(true);
    setStatusMsg('Menyiapkan naskah Bahasa Indonesia, Jawa, Sunda, dan Madura…');

    try {
      const translated = await translateCatalogText(
        formKind === 'obat'
          ? {
              kind: 'obat',
              nama: obatNama.trim(),
              dosis: obatDosis.trim(),
              bentuk: obatBentuk.trim(),
            }
          : {
              kind: 'aturan',
              teks_id: aturanTeksId,
              frekuensi: aturanFrekuensi,
              waktu_makan: aturanWaktuMakan,
              catatan: aturanCatatan.trim(),
            }
      );

      setLangMap((prev) => ({
        id: { ...prev.id, text: translated.teks_id, base64: '', stale: false, error: '' },
        jv: { ...prev.jv, text: translated.teks_jv, base64: '', stale: false, error: '' },
        su: { ...prev.su, text: translated.teks_su, base64: '', stale: false, error: '' },
        mad: { ...prev.mad, text: translated.teks_mad, base64: '', stale: false, error: '' },
      }));
      setTranslating(false);

      const texts: Record<BahasaKode, string> = {
        id: translated.teks_id,
        jv: translated.teks_jv,
        su: translated.teks_su,
        mad: translated.teks_mad,
      };

      let okCount = 0;
      for (const b of BAHASA_AKTIF) {
        setStatusMsg(`Membuat audio MP3 ${b.label}…`);
        const ok = await generateSingleAudio(b.kode, texts[b.kode]);
        if (ok) okCount += 1;
      }

      if (okCount === BAHASA_AKTIF.length) {
        setStatusMsg('Selesai. Tinjau teks & putar keempat audio MP3 sebelum menyimpan.');
      } else {
        setStatusMsg('');
        setErrorMsg(
          `${okCount} dari ${BAHASA_AKTIF.length} MP3 berhasil dibuat. Klik Buat Ulang Audio pada bahasa yang belum selesai.`
        );
      }
    } catch (err) {
      setTranslating(false);
      setStatusMsg('');
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menerjemahkan teks ke bahasa daerah.'
      );
    }
  }

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('Menyimpan data dan mengunggah audio MP3 ke Supabase…');

    try {
      const audioPayload = {
        id: langMap.id.uploadedFile || langMap.id.base64 || null,
        jv: langMap.jv.uploadedFile || langMap.jv.base64 || null,
        su: langMap.su.uploadedFile || langMap.su.base64 || null,
        mad: langMap.mad.uploadedFile || langMap.mad.base64 || null,
      };

      const existingUrls = {
        audio_id_url: langMap.id.existingUrl,
        audio_jv_url: langMap.jv.existingUrl,
        audio_su_url: langMap.su.existingUrl,
        audio_mad_url: langMap.mad.existingUrl,
      };

      if (formKind === 'obat') {
        const saved = await upsertObat(
          {
            id: obatId.trim(),
            nama: obatNama.trim(),
            dosis: obatDosis.trim(),
            bentuk: obatBentuk.trim(),
            audio: audioPayload,
            existingUrls,
          },
          Boolean(editingId)
        );
        await onCatalogChanged('obat', saved.id);
        resetForm('obat', [...obatList.filter((o) => o.id !== saved.id), saved], aturanList);
        setStatusMsg(
          editingId
            ? `Obat ${saved.id} — ${saved.nama} berhasil diperbarui.`
            : `Obat ${saved.id} — ${saved.nama} berhasil ditambahkan ke database.`
        );
      } else {
        const saved = await upsertAturanPakai(
          {
            id: aturanId.trim(),
            frekuensi: aturanFrekuensi,
            waktu_makan: aturanWaktuMakan,
            catatan: aturanCatatan.trim(),
            teks_id: langMap.id.text.trim() || aturanTeksId,
            teks_jv: langMap.jv.text.trim(),
            teks_su: langMap.su.text.trim(),
            teks_mad: langMap.mad.text.trim(),
            audio: audioPayload,
            existingUrls,
          },
          Boolean(editingId)
        );
        await onCatalogChanged('aturan', saved.id);
        resetForm('aturan', obatList, [...aturanList.filter((a) => a.id !== saved.id), saved]);
        setStatusMsg(
          editingId
            ? `Aturan pakai ${saved.id} berhasil diperbarui.`
            : `Aturan pakai ${saved.id} berhasil ditambahkan ke database.`
        );
      }
    } catch (err) {
      setStatusMsg('');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data ke Supabase.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleObat(item: Obat) {
    setTableError('');
    setTableNotice('');
    try {
      await toggleObatAktif(item.id, !item.aktif);
      await onCatalogChanged();
      setTableNotice(
        `Status obat ${item.id} diubah menjadi ${!item.aktif ? 'Aktif' : 'Nonaktif'}.`
      );
    } catch (err) {
      setTableError(err instanceof Error ? err.message : 'Gagal memperbarui status obat.');
    }
  }

  async function handleDeleteObat(item: Obat) {
    setTableError('');
    setTableNotice('');
    try {
      await deleteObat(item.id);
      await onCatalogChanged();
      setTableNotice(`Obat ${item.id} (${item.nama}) telah dihapus.`);
      if (editingId === item.id) resetForm('obat');
    } catch (err) {
      setTableError(err instanceof Error ? err.message : 'Gagal menghapus obat.');
    }
  }

  async function handleToggleAturan(item: AturanPakai) {
    setTableError('');
    setTableNotice('');
    const nextAktif = !(item.aktif !== false);
    try {
      await toggleAturanAktif(item.id, nextAktif);
      await onCatalogChanged();
      setTableNotice(`Status aturan ${item.id} diubah menjadi ${nextAktif ? 'Aktif' : 'Nonaktif'}.`);
    } catch (err) {
      setTableError(err instanceof Error ? err.message : 'Gagal memperbarui status aturan pakai.');
    }
  }

  async function handleDeleteAturan(item: AturanPakai) {
    setTableError('');
    setTableNotice('');
    try {
      await deleteAturanPakai(item.id);
      await onCatalogChanged();
      setTableNotice(`Aturan pakai ${item.id} telah dihapus.`);
      if (editingId === item.id) resetForm('aturan');
    } catch (err) {
      setTableError(err instanceof Error ? err.message : 'Gagal menghapus aturan pakai.');
    }
  }

  return (
    <div className="catalog-stack">
      <section className="card" aria-labelledby="catalog-form-title">
        <div className="panel-title-row">
          <div>
            <h2 id="catalog-form-title">
              {editingId
                ? `Ubah ${formKind === 'obat' ? 'Obat' : 'Aturan Pakai'} (${editingId})`
                : 'Kelola Katalog Obat & Aturan Pakai (CRUD)'}
            </h2>
            <p className="muted-sm">
              Pilih mode <strong>Otomatis</strong> (terjemah &amp; buat MP3 di server) atau{' '}
              <strong>Manual</strong> (tulis teks &amp; unggah file MP3 sendiri).
            </p>
          </div>

          <div className="catalog-header-switches">
            <div className="auth-tabs catalog-kind-switch" role="tablist" aria-label="Jenis katalog">
              <button
                type="button"
                role="tab"
                aria-selected={formKind === 'obat'}
                className={`auth-tab ${formKind === 'obat' ? 'is-active' : ''}`}
                onClick={() => resetForm('obat')}
                disabled={isBusy}
              >
                Obat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={formKind === 'aturan'}
                className={`auth-tab ${formKind === 'aturan' ? 'is-active' : ''}`}
                onClick={() => resetForm('aturan')}
                disabled={isBusy}
              >
                Aturan Pakai
              </button>
            </div>

            <div className="auth-tabs catalog-mode-switch" role="tablist" aria-label="Mode pengisian">
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === 'otomatis'}
                className={`auth-tab ${entryMode === 'otomatis' ? 'is-active' : ''}`}
                onClick={() => {
                  setEntryMode('otomatis');
                  setVerifiedReviewed(false);
                }}
                disabled={isBusy}
              >
                Otomatis
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === 'manual'}
                className={`auth-tab ${entryMode === 'manual' ? 'is-active' : ''}`}
                onClick={() => {
                  setEntryMode('manual');
                  setVerifiedReviewed(false);
                }}
                disabled={isBusy}
              >
                Manual
              </button>
            </div>
          </div>
        </div>

        {/* Tahap 1: Data Utama */}
        <div className="catalog-step-block">
          <h3 className="catalog-step-title">
            1. Data {formKind === 'obat' ? 'Obat' : 'Aturan Pakai (1x / 2x / 3x & Waktu Makan)'}
          </h3>

          {formKind === 'obat' ? (
            <div className="form-grid-4">
              <div className="field">
                <label htmlFor="cat-obat-id">Kode Obat</label>
                <input
                  id="cat-obat-id"
                  className="mono"
                  type="text"
                  value={obatId}
                  onChange={(e) => {
                    setObatId(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder={suggestedObatId}
                  maxLength={24}
                  disabled={isBusy || Boolean(editingId)}
                />
              </div>

              <div className="field">
                <label htmlFor="cat-obat-nama">Nama Obat</label>
                <input
                  id="cat-obat-nama"
                  type="text"
                  value={obatNama}
                  onChange={(e) => setObatNama(e.target.value)}
                  placeholder="Contoh: Ibuprofen"
                  maxLength={120}
                  disabled={isBusy}
                />
              </div>

              <div className="field">
                <label htmlFor="cat-obat-dosis">Dosis</label>
                <input
                  id="cat-obat-dosis"
                  type="text"
                  value={obatDosis}
                  onChange={(e) => setObatDosis(e.target.value)}
                  placeholder="Contoh: 400 mg"
                  maxLength={60}
                  disabled={isBusy}
                />
              </div>

              <div className="field">
                <label htmlFor="cat-obat-bentuk">Bentuk Sediaan</label>
                <select
                  id="cat-obat-bentuk"
                  value={obatBentuk}
                  onChange={(e) => setObatBentuk(e.target.value)}
                  disabled={isBusy}
                >
                  {BENTUK_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="stack-md">
              <div className="form-grid-4">
                <div className="field">
                  <label htmlFor="cat-aturan-id">Kode Aturan</label>
                  <input
                    id="cat-aturan-id"
                    className="mono"
                    type="text"
                    value={aturanId}
                    onChange={(e) => {
                      setAturanId(e.target.value.toUpperCase());
                      setErrorMsg('');
                    }}
                    placeholder={suggestedAturanId}
                    maxLength={24}
                    disabled={isBusy || Boolean(editingId)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="cat-aturan-frek">Frekuensi</label>
                  <select
                    id="cat-aturan-frek"
                    value={aturanFrekuensi}
                    onChange={(e) =>
                      setAturanFrekuensi(e.target.value as '1x1' | '2x1' | '3x1')
                    }
                    disabled={isBusy}
                  >
                    <option value="1x1">1x sehari (malam)</option>
                    <option value="2x1">2x sehari (pagi, malam)</option>
                    <option value="3x1">3x sehari (pagi, siang, malam)</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="cat-aturan-makan">Waktu Makan</label>
                  <select
                    id="cat-aturan-makan"
                    value={aturanWaktuMakan}
                    onChange={(e) => setAturanWaktuMakan(e.target.value as WaktuMakan)}
                    disabled={isBusy}
                  >
                    <option value="sesudah">Sesudah makan</option>
                    <option value="sebelum">Sebelum makan</option>
                    <option value="saat">Saat makan</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="cat-aturan-catatan">Catatan Opsional</label>
                  <input
                    id="cat-aturan-catatan"
                    type="text"
                    value={aturanCatatan}
                    onChange={(e) => setAturanCatatan(e.target.value)}
                    placeholder="Misal: Wajib dihabiskan"
                    maxLength={140}
                    disabled={isBusy}
                  />
                </div>
              </div>

              <div className="generated-rule-box">
                <span className="script-label">Kalimat Bahasa Indonesia (Otomatis dari Paket)</span>
                <p>{aturanTeksId}</p>
              </div>
            </div>
          )}

          {hasDuplicateId && (
            <div className="alert-warn" role="alert">
              Kode <strong>{activeId}</strong> sudah terdaftar. Ubah kode atau klik Edit pada tabel
              di bawah.
            </div>
          )}

          {entryMode === 'otomatis' && (
            <div className="save-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleAutoTranslateAndGenerate}
                disabled={isBusy}
              >
                {translating
                  ? 'Menyiapkan 4 Bahasa…'
                  : isAnyAudioLoading
                    ? 'Membuat Audio MP3…'
                    : 'Terjemahkan & Buat Audio MP3'}
              </button>
              <span className="muted-xs">
                Hasil terjemahan dan MP3 ditampilkan untuk Anda tinjau sebelum masuk ke database.
              </span>
            </div>
          )}

          {statusMsg && (
            <div className="alert-status" role="status" aria-live="polite">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="alert-danger" role="alert">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Tahap 2: Bahasa Indonesia, Jawa, Sunda, Madura & Audio MP3 */}
        <div className="catalog-step-block">
          <h3 className="catalog-step-title">
            2. Teks &amp; Audio MP3 (Indonesia, Jawa, Sunda, Madura)
          </h3>

          <div className="catalog-lang-grid">
            {BAHASA_AKTIF.map((b) => {
              const s = langMap[b.kode];
              const previewSrc = s.uploadedPreviewUrl
                ? s.uploadedPreviewUrl
                : s.base64
                  ? `data:audio/mpeg;base64,${s.base64}`
                  : s.existingUrl || '';
              const isReady = Boolean(previewSrc) && !s.stale && !s.loading;

              return (
                <div
                  key={b.kode}
                  className={`catalog-lang-card ${isReady ? 'is-ready' : ''} ${s.stale ? 'is-stale' : ''}`}
                >
                  <div className="catalog-lang-head">
                    <strong>{b.label}</strong>
                    <span className="mono muted-xs">
                      {b.kode}/{activeId || 'id'}.mp3
                      {s.sizeBytes > 0 ? ` · ${formatBytes(s.sizeBytes)}` : ''}
                    </span>
                  </div>

                  <textarea
                    rows={3}
                    aria-label={`Teks ${b.label}`}
                    value={s.text}
                    onChange={(e) => updateLangText(b.kode, e.target.value)}
                    placeholder={`Teks ${b.label}…`}
                    maxLength={420}
                    disabled={translating || s.loading || saving}
                  />

                  {s.stale && (
                    <p className="catalog-stale-note">
                      Teks berubah — klik Buat Ulang Audio agar suara sesuai.
                    </p>
                  )}

                  {previewSrc ? (
                    <audio
                      className="catalog-audio-player"
                      controls
                      preload="metadata"
                      src={previewSrc}
                      aria-label={`Pratinjau audio ${b.label}`}
                    />
                  ) : (
                    <div className="catalog-audio-empty muted-xs">
                      {s.loading ? 'Membuat audio MP3…' : 'Belum ada file MP3.'}
                    </div>
                  )}

                  {s.error && (
                    <p className="catalog-lang-error" role="alert">
                      {s.error}
                    </p>
                  )}

                  {entryMode === 'otomatis' ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={() => generateSingleAudio(b.kode)}
                      disabled={translating || s.loading || saving || !s.text.trim()}
                    >
                      {s.loading
                        ? 'Membuat MP3…'
                        : s.base64
                          ? 'Buat Ulang Audio'
                          : 'Buat Audio MP3'}
                    </button>
                  ) : (
                    <label className="file-upload-btn">
                      <span>{s.uploadedFile ? `Ganti: ${s.uploadedFile.name}` : 'Unggah File .mp3'}</span>
                      <input
                        type="file"
                        accept=".mp3,audio/mpeg"
                        onChange={(e) =>
                          handleManualFileChange(b.kode, e.target.files?.[0] ?? null)
                        }
                        disabled={saving}
                      />
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Tahap 3: Verifikasi & Simpan */}
        <div className="catalog-step-block">
          <h3 className="catalog-step-title">3. Verifikasi &amp; Simpan ke PostgreSQL Supabase</h3>

          <label className="verify-checkbox">
            <input
              type="checkbox"
              checked={verifiedReviewed}
              onChange={(e) => setVerifiedReviewed(e.target.checked)}
              disabled={isBusy}
            />
            <span>
              Data {formKind === 'obat' ? 'obat' : 'aturan pakai'}, teks 4 bahasa, dan audio sudah
              saya periksa sebelum disimpan.
            </span>
          </label>

          <div className="save-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canSave}
              onClick={handleSave}
            >
              {saving
                ? 'Menyimpan…'
                : editingId
                  ? 'Simpan Perubahan'
                  : formKind === 'obat'
                    ? 'Simpan Obat Baru'
                    : 'Simpan Aturan Baru'}
            </button>
            {editingId && (
              <button
                type="button"
                className="btn btn-outline"
                disabled={isBusy}
                onClick={() => resetForm(formKind)}
              >
                Batal Edit
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Filter Pencarian Katalog (disimpan di localStorage) */}
      <div className="catalog-search-bar">
        <div className="field">
          <label htmlFor="catalog-search">Cari Obat atau Aturan Pakai</label>
          <input
            id="catalog-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode, nama obat, dosis, atau frekuensi…"
          />
        </div>
      </div>

      {tableNotice && (
        <div className="alert-ok" role="status">
          {tableNotice}
        </div>
      )}
      {tableError && (
        <div className="alert-danger" role="alert">
          {tableError}
        </div>
      )}

      {/* Tabel CRUD Obat */}
      <section className="card" aria-labelledby="catalog-obat-list-title">
        <div className="panel-title-row">
          <div>
            <h2 id="catalog-obat-list-title">
              Daftar Obat Terdaftar ({filteredObat.length})
            </h2>
            <p className="muted-sm">
              Cakupan purwarupa: 10–15 jenis obat umum dan penyakit kronis di fasilitas layanan
              primer.
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama Obat</th>
                <th>Dosis &amp; Bentuk</th>
                <th>Audio</th>
                <th>Status</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredObat.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted-sm">
                    Belum ada data obat yang cocok.
                  </td>
                </tr>
              ) : (
                filteredObat.map((o) => (
                  <tr key={o.id}>
                    <td className="mono">{o.id}</td>
                    <td>
                      <strong>{o.nama}</strong>
                    </td>
                    <td>
                      {o.dosis} · {o.bentuk}
                    </td>
                    <td>
                      <span className={hasCloudAudio(o) ? 'status-ok' : 'status-off'}>
                        {hasCloudAudio(o) ? 'MP3 Storage' : 'Lokal/Belum'}
                      </span>
                    </td>
                    <td>
                      <span className={o.aktif ? 'status-ok' : 'status-off'}>
                        {o.aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="text-right row-actions">
                      <button
                        type="button"
                        className="btn-link-inline"
                        onClick={() => handleStartEditObat(o)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-link-inline"
                        onClick={() => handleToggleObat(o)}
                      >
                        {o.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        className="btn-link-inline btn-link-danger"
                        onClick={() => handleDeleteObat(o)}
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tabel CRUD Aturan Pakai */}
      <section className="card" aria-labelledby="catalog-aturan-list-title">
        <h2 id="catalog-aturan-list-title">Daftar Aturan Pakai ({filteredAturan.length})</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Paket</th>
                <th>Aturan Bahasa Indonesia</th>
                <th>Audio</th>
                <th>Status</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredAturan.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted-sm">
                    Belum ada data aturan pakai yang cocok.
                  </td>
                </tr>
              ) : (
                filteredAturan.map((a) => (
                  <tr key={a.id}>
                    <td className="mono">{a.id}</td>
                    <td>
                      {a.frekuensi} · {a.waktu_makan}
                    </td>
                    <td>{a.teks_id}</td>
                    <td>
                      <span className={hasCloudAudio(a) ? 'status-ok' : 'status-off'}>
                        {hasCloudAudio(a) ? 'MP3 Storage' : 'Lokal/Belum'}
                      </span>
                    </td>
                    <td>
                      <span className={a.aktif !== false ? 'status-ok' : 'status-off'}>
                        {a.aktif !== false ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="text-right row-actions">
                      <button
                        type="button"
                        className="btn-link-inline"
                        onClick={() => handleStartEditAturan(a)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-link-inline"
                        onClick={() => handleToggleAturan(a)}
                      >
                        {a.aktif !== false ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        className="btn-link-inline btn-link-danger"
                        onClick={() => handleDeleteAturan(a)}
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
