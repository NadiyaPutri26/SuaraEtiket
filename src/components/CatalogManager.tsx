import { useEffect, useMemo, useState } from 'react';
import { Sparkles, Upload, RefreshCw, Plus, Search, Volume2, Square } from 'lucide-react';
import {
  CatalogApiError,
  generateCatalogAudioMp3,
  translateCatalogText,
} from '../lib/catalogApi';
import {
  isBrowserVoiceSupported,
  speakWithBrowserVoice,
  stopBrowserVoice,
} from '../lib/audioPlayer';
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
  hasUploadedAudio,
  type AturanPakai,
  type BahasaKode,
  type NotifikasiKategori,
  type Obat,
  type WaktuMakan,
} from '../types';

export type CatalogKind = 'obat' | 'aturan';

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
  mode: CatalogKind;
  onSwitchMode: (mode: CatalogKind) => void;
  obatList: Obat[];
  aturanList: AturanPakai[];
  onCatalogChanged: (kind?: CatalogKind, focusId?: string) => Promise<void>;
  onNotify: (input: {
    kategori: NotifikasiKategori;
    judul: string;
    pesan: string;
    tone: 'success' | 'error' | 'info';
  }) => void;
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
  const empty = (): LangAudioState => ({
    text: '',
    base64: '',
    uploadedFile: null,
    uploadedPreviewUrl: '',
    existingUrl: null,
    sizeBytes: 0,
    loading: false,
    stale: false,
    error: '',
  });
  return { id: empty(), jv: empty(), su: empty(), mad: empty() };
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
  mode,
  onSwitchMode,
  obatList,
  aturanList,
  onCatalogChanged,
  onNotify,
}: CatalogManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>(() => readCatalogFilter());

  // Form Obat (tanpa audio)
  const initialDraft = useMemo(() => readObatDraft(), []);
  const [obatId, setObatId] = useState<string>(() => initialDraft?.id || getNextObatId(obatList));
  const [obatNama, setObatNama] = useState<string>(() => initialDraft?.nama || '');
  const [obatDosis, setObatDosis] = useState<string>(() => initialDraft?.dosis || '');
  const [obatBentuk, setObatBentuk] = useState<string>(() => initialDraft?.bentuk || 'Tablet');

  // Form Aturan Pakai (dengan teks & audio 4 bahasa)
  const [aturanId, setAturanId] = useState<string>(() => getNextAturanId(aturanList));
  const [aturanFrekuensi, setAturanFrekuensi] = useState<'1x1' | '2x1' | '3x1'>('3x1');
  const [aturanWaktuMakan, setAturanWaktuMakan] = useState<WaktuMakan>('sesudah');
  const [aturanCatatan, setAturanCatatan] = useState<string>('');

  const aturanTeksId = useMemo(
    () => buildStandardDosageText(aturanFrekuensi, aturanWaktuMakan, aturanCatatan),
    [aturanFrekuensi, aturanWaktuMakan, aturanCatatan]
  );

  const [langMap, setLangMap] = useState<Record<BahasaKode, LangAudioState>>(createEmptyLangMap);
  const [translating, setTranslating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [speakingLang, setSpeakingLang] = useState<BahasaKode | null>(null);
  const [quotaFallbackNotice, setQuotaFallbackNotice] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const browserVoiceReady = useMemo(() => isBrowserVoiceSupported(), []);

  const suggestedObatId = useMemo(() => getNextObatId(obatList), [obatList]);
  const suggestedAturanId = useMemo(() => getNextAturanId(aturanList), [aturanList]);

  useEffect(() => {
    writeCatalogFilter(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    if (mode === 'obat' && !editingId) {
      writeObatDraft({ id: obatId, nama: obatNama, dosis: obatDosis, bentuk: obatBentuk });
    }
  }, [mode, editingId, obatId, obatNama, obatDosis, obatBentuk]);

  useEffect(() => {
    // Bersihkan mode edit saat pengguna berpindah halaman Obat <-> Aturan
    setEditingId(null);
    setStatusMsg('');
    setErrorMsg('');
    if (mode === 'obat') {
      setObatId((curr) => curr || getNextObatId(obatList));
    } else {
      setAturanId((curr) => curr || getNextAturanId(aturanList));
      setLangMap((prev) =>
        prev.id.text.trim() ? prev : { ...prev, id: { ...prev.id, text: aturanTeksId } }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    return () => {
      stopBrowserVoice();
      for (const b of BAHASA_AKTIF) {
        const url = langMap[b.kode].uploadedPreviewUrl;
        if (url) URL.revokeObjectURL(url);
      }
    };
  }, [langMap]);

  const activeId = mode === 'obat' ? obatId : aturanId;
  const isAnyAudioLoading = BAHASA_AKTIF.some((b) => langMap[b.kode].loading);
  const isBusy = translating || isAnyAudioLoading || saving;

  const hasDuplicateId =
    !editingId &&
    (mode === 'obat'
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
    if (mode === 'obat') {
      return Boolean(obatNama.trim() && obatDosis.trim() && obatBentuk.trim());
    }
    const idText = langMap.id.text.trim() || aturanTeksId.trim();
    const hasRegionals =
      langMap.jv.text.trim().length > 0 &&
      langMap.su.text.trim().length > 0 &&
      langMap.mad.text.trim().length > 0;
    return Boolean(idText && hasRegionals);
  }, [
    isBusy,
    hasDuplicateId,
    activeId,
    mode,
    obatNama,
    obatDosis,
    obatBentuk,
    langMap,
    aturanTeksId,
  ]);

  function resetForm(
    targetMode: CatalogKind = mode,
    nextObatList = obatList,
    nextAturanList = aturanList
  ) {
    setEditingId(null);
    setStatusMsg('');
    setErrorMsg('');
    if (targetMode === 'obat') {
      const nextId = getNextObatId(nextObatList);
      setObatId(nextId);
      setObatNama('');
      setObatDosis('');
      setObatBentuk('Tablet');
      writeObatDraft({ id: nextId, nama: '', dosis: '', bentuk: 'Tablet' });
    } else {
      setAturanId(getNextAturanId(nextAturanList));
      setAturanFrekuensi('3x1');
      setAturanWaktuMakan('sesudah');
      setAturanCatatan('');
      const fresh = createEmptyLangMap();
      fresh.id.text = buildStandardDosageText('3x1', 'sesudah', '');
      setLangMap(fresh);
    }
  }

  function handleStartEditObat(item: Obat) {
    if (mode !== 'obat') onSwitchMode('obat');
    setEditingId(item.id);
    setObatId(item.id);
    setObatNama(item.nama);
    setObatDosis(item.dosis);
    setObatBentuk(item.bentuk);
    setStatusMsg(`Mengubah data obat ${item.id} — ${item.nama}.`);
    setErrorMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleStartEditAturan(item: AturanPakai) {
    if (mode !== 'aturan') onSwitchMode('aturan');
    setEditingId(item.id);
    setAturanId(item.id);
    setAturanFrekuensi(normalizeFreqPreset(item.frekuensi));
    setAturanWaktuMakan(item.waktu_makan);
    setAturanCatatan(item.catatan ?? '');
    const fresh = createEmptyLangMap();
    setLangMap({
      id: { ...fresh.id, text: item.teks_id, existingUrl: item.audio_id_url ?? null },
      jv: { ...fresh.jv, text: item.teks_jv, existingUrl: item.audio_jv_url ?? null },
      su: { ...fresh.su, text: item.teks_su, existingUrl: item.audio_su_url ?? null },
      mad: { ...fresh.mad, text: item.teks_mad, existingUrl: item.audio_mad_url ?? null },
    });
    setStatusMsg(`Mengubah aturan pakai ${item.id}.`);
    setErrorMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateLangText(kode: BahasaKode, value: string) {
    setLangMap((prev) => ({
      ...prev,
      [kode]: {
        ...prev[kode],
        text: value,
        stale: Boolean(prev[kode].base64),
        error: '',
      },
    }));
  }

  function handleFileUpload(kode: BahasaKode, file: File | null) {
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

  function handleToggleBrowserVoice(kode: BahasaKode) {
    if (speakingLang === kode) {
      stopBrowserVoice();
      setSpeakingLang(null);
      return;
    }
    const text = (langMap[kode].text || (kode === 'id' ? aturanTeksId : '')).trim();
    if (!text) {
      setLangMap((prev) => ({
        ...prev,
        [kode]: { ...prev[kode], error: `Isi naskah ${BAHASA_LABEL[kode]} terlebih dahulu.` },
      }));
      return;
    }
    setLangMap((prev) => ({ ...prev, [kode]: { ...prev[kode], error: '' } }));
    setSpeakingLang(kode);
    speakWithBrowserVoice(text, kode, {
      onEnd: () => setSpeakingLang(null),
      onError: (msg) => {
        setSpeakingLang(null);
        setLangMap((prev) => ({ ...prev, [kode]: { ...prev[kode], error: msg } }));
      },
    });
  }

  async function generateSingleAudio(kode: BahasaKode, textOverride?: string): Promise<'ok' | 'quota' | 'error'> {
    const targetText = (textOverride ?? langMap[kode].text).trim();
    if (!targetText) {
      setLangMap((prev) => ({
        ...prev,
        [kode]: { ...prev[kode], error: `Isi naskah ${BAHASA_LABEL[kode]} terlebih dahulu.` },
      }));
      return 'error';
    }

    setLangMap((prev) => ({
      ...prev,
      [kode]: { ...prev[kode], loading: true, error: '' },
    }));

    try {
      const audio = await generateCatalogAudioMp3(kode, targetText);
      setQuotaFallbackNotice(false);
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
      return 'ok';
    } catch (err) {
      const isQuota = err instanceof CatalogApiError && err.fallbackBrowserVoice;
      const msg = err instanceof Error ? err.message : `Gagal membuat audio ${BAHASA_LABEL[kode]}.`;
      if (isQuota) {
        setQuotaFallbackNotice(true);
      }
      setLangMap((prev) => ({
        ...prev,
        [kode]: {
          ...prev[kode],
          loading: false,
          error: isQuota
            ? 'Kuota MP3 otomatis habis — tekan Suara Browser di bawah atau unggah .mp3.'
            : msg,
        },
      }));
      return isQuota ? 'quota' : 'error';
    }
  }

  async function handleAutoTranslateAndGenerate() {
    setErrorMsg('');
    setStatusMsg('');
    setQuotaFallbackNotice(false);
    stopBrowserVoice();
    setSpeakingLang(null);

    if (!aturanId.trim()) {
      setErrorMsg('Isi kode aturan pakai terlebih dahulu (contoh: A5).');
      return;
    }

    setTranslating(true);
    setStatusMsg('Menerjemahkan aturan pakai ke empat bahasa…');

    try {
      const translated = await translateCatalogText({
        kind: 'aturan',
        teks_id: aturanTeksId,
        frekuensi: aturanFrekuensi,
        waktu_makan: aturanWaktuMakan,
        catatan: aturanCatatan.trim(),
      });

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
      let hitQuota = false;
      for (const b of BAHASA_AKTIF) {
        setStatusMsg(`Membuat audio ${b.label}…`);
        const result = await generateSingleAudio(b.kode, texts[b.kode]);
        if (result === 'ok') {
          okCount += 1;
        } else if (result === 'quota') {
          hitQuota = true;
          break;
        }
      }

      if (okCount === BAHASA_AKTIF.length) {
        const msg = 'Keempat naskah dan audio MP3 selesai dibuat. Silakan putar untuk memeriksa.';
        setStatusMsg(msg);
        onNotify({
          kategori: 'aturan',
          judul: 'Audio aturan pakai siap',
          pesan: `Naskah dan audio 4 bahasa untuk kode ${aturanId} berhasil dibuat.`,
          tone: 'success',
        });
      } else if (hitQuota) {
        setStatusMsg('');
        setQuotaFallbackNotice(true);
        const msg =
          'Terjemahan 4 bahasa selesai, tetapi kuota harian pembuatan MP3 sedang penuh. Anda tetap bisa mendengarkan dengan Suara Browser (gratis), menyimpan aturan pakai, atau mengunggah file .mp3 sendiri.';
        setErrorMsg(msg);
        onNotify({
          kategori: 'aturan',
          judul: 'Beralih ke Suara Browser',
          pesan: 'Kuota MP3 otomatis habis. Gunakan tombol Suara Browser atau unggah .mp3.',
          tone: 'info',
        });
      } else if (okCount > 0) {
        setStatusMsg('');
        setErrorMsg(
          `Terjemahan selesai, namun hanya ${okCount} dari 4 audio MP3 yang berhasil dibuat. Anda dapat mengulangi, memakai Suara Browser, atau mengunggah file .mp3.`
        );
      } else {
        setStatusMsg('');
        setErrorMsg(
          'Terjemahan selesai, tetapi pembuatan MP3 otomatis belum tersedia. Gunakan Suara Browser atau unggah file .mp3 pada tiap bahasa.'
        );
      }
    } catch (err) {
      setTranslating(false);
      setStatusMsg('');
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyiapkan terjemahan dan audio. Anda tetap dapat mengisi naskah dan mengunggah file .mp3 sendiri.';
      setErrorMsg(msg);
      onNotify({
        kategori: 'aturan',
        judul: 'Terjemahan otomatis gagal',
        pesan: msg,
        tone: 'error',
      });
    }
  }

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    setErrorMsg('');
    setStatusMsg(mode === 'obat' ? 'Menyimpan data obat…' : 'Menyimpan aturan pakai dan audio…');

    try {
      if (mode === 'obat') {
        const saved = await upsertObat(
          {
            id: obatId.trim(),
            nama: obatNama.trim(),
            dosis: obatDosis.trim(),
            bentuk: obatBentuk.trim(),
          },
          Boolean(editingId)
        );
        await onCatalogChanged('obat', saved.id);
        const judul = editingId ? 'Data obat diperbarui' : 'Obat berhasil ditambahkan';
        const pesan = `${saved.id} — ${saved.nama} ${saved.dosis} (${saved.bentuk})`;
        resetForm('obat', [...obatList.filter((o) => o.id !== saved.id), saved], aturanList);
        setStatusMsg(`${judul}: ${pesan}.`);
        onNotify({ kategori: 'obat', judul, pesan, tone: 'success' });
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
            audio: {
              id: langMap.id.uploadedFile || langMap.id.base64 || null,
              jv: langMap.jv.uploadedFile || langMap.jv.base64 || null,
              su: langMap.su.uploadedFile || langMap.su.base64 || null,
              mad: langMap.mad.uploadedFile || langMap.mad.base64 || null,
            },
            existingUrls: {
              audio_id_url: langMap.id.existingUrl,
              audio_jv_url: langMap.jv.existingUrl,
              audio_su_url: langMap.su.existingUrl,
              audio_mad_url: langMap.mad.existingUrl,
            },
          },
          Boolean(editingId)
        );
        await onCatalogChanged('aturan', saved.id);
        const judul = editingId ? 'Aturan pakai diperbarui' : 'Aturan pakai berhasil ditambahkan';
        const pesan = `${saved.id} · ${saved.frekuensi} ${saved.waktu_makan} makan`;
        resetForm('aturan', obatList, [...aturanList.filter((a) => a.id !== saved.id), saved]);
        setStatusMsg(`${judul}: ${pesan}.`);
        onNotify({ kategori: 'aturan', judul, pesan, tone: 'success' });
      }
    } catch (err) {
      setStatusMsg('');
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data.';
      setErrorMsg(msg);
      onNotify({
        kategori: mode === 'obat' ? 'obat' : 'aturan',
        judul: 'Gagal menyimpan data',
        pesan: msg,
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleObat(item: Obat) {
    try {
      await toggleObatAktif(item.id, !item.aktif);
      await onCatalogChanged();
      onNotify({
        kategori: 'obat',
        judul: 'Status obat diperbarui',
        pesan: `${item.nama} sekarang ${!item.aktif ? 'Aktif' : 'Nonaktif'}.`,
        tone: 'info',
      });
    } catch (err) {
      onNotify({
        kategori: 'obat',
        judul: 'Gagal memperbarui status',
        pesan: err instanceof Error ? err.message : 'Tidak dapat mengubah status obat.',
        tone: 'error',
      });
    }
  }

  async function handleDeleteObat(item: Obat) {
    try {
      await deleteObat(item.id);
      await onCatalogChanged();
      if (editingId === item.id) resetForm('obat');
      onNotify({
        kategori: 'obat',
        judul: 'Obat dihapus',
        pesan: `${item.id} — ${item.nama} telah dihapus dari daftar.`,
        tone: 'success',
      });
    } catch (err) {
      onNotify({
        kategori: 'obat',
        judul: 'Tidak dapat menghapus obat',
        pesan: err instanceof Error ? err.message : 'Obat gagal dihapus.',
        tone: 'error',
      });
    }
  }

  async function handleToggleAturan(item: AturanPakai) {
    const nextAktif = !(item.aktif !== false);
    try {
      await toggleAturanAktif(item.id, nextAktif);
      await onCatalogChanged();
      onNotify({
        kategori: 'aturan',
        judul: 'Status aturan diperbarui',
        pesan: `${item.id} sekarang ${nextAktif ? 'Aktif' : 'Nonaktif'}.`,
        tone: 'info',
      });
    } catch (err) {
      onNotify({
        kategori: 'aturan',
        judul: 'Gagal memperbarui status',
        pesan: err instanceof Error ? err.message : 'Tidak dapat mengubah status aturan pakai.',
        tone: 'error',
      });
    }
  }

  async function handleDeleteAturan(item: AturanPakai) {
    try {
      await deleteAturanPakai(item.id);
      await onCatalogChanged();
      if (editingId === item.id) resetForm('aturan');
      onNotify({
        kategori: 'aturan',
        judul: 'Aturan pakai dihapus',
        pesan: `Kode ${item.id} telah dihapus dari daftar.`,
        tone: 'success',
      });
    } catch (err) {
      onNotify({
        kategori: 'aturan',
        judul: 'Tidak dapat menghapus aturan',
        pesan: err instanceof Error ? err.message : 'Aturan pakai gagal dihapus.',
        tone: 'error',
      });
    }
  }

  return (
    <div className="catalog-stack">
      <section className="card ws-card" aria-labelledby="catalog-form-title">
        <div className="panel-title-row">
          <div>
            <h2 id="catalog-form-title">
              {mode === 'obat'
                ? editingId
                  ? `Ubah Obat (${editingId})`
                  : 'Tambah Obat'
                : editingId
                  ? `Ubah Aturan Pakai (${editingId})`
                  : 'Tambah Aturan Pakai'}
            </h2>
            <p className="muted-sm">
              {mode === 'obat'
                ? 'Catat kode, nama obat, dosis, dan bentuk sediaan. Bagian obat tidak menggunakan file audio.'
                : 'Susun kalimat aturan pakai, terjemahkan ke empat bahasa, lalu buat atau unggah audio .mp3.'}
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => resetForm(mode)}
              disabled={isBusy}
            >
              Batal Ubah
            </button>
          )}
        </div>

        {mode === 'obat' ? (
          <div className="stack-md">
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

            {hasDuplicateId && (
              <div className="alert-warn" role="alert">
                Kode obat <strong>{obatId}</strong> sudah terdaftar. Gunakan kode lain atau pilih
                Ubah pada tabel di bawah.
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

            <div className="save-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canSave}
                onClick={handleSave}
              >
                <Plus size={16} aria-hidden="true" />
                <span>
                  {saving ? 'Menyimpan…' : editingId ? 'Simpan Perubahan Obat' : 'Tambah Obat'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="stack-lg">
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
                    onChange={(e) => {
                      const next = e.target.value as '1x1' | '2x1' | '3x1';
                      setAturanFrekuensi(next);
                      const nextText = buildStandardDosageText(next, aturanWaktuMakan, aturanCatatan);
                      setLangMap((prev) => ({ ...prev, id: { ...prev.id, text: nextText } }));
                    }}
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
                    onChange={(e) => {
                      const next = e.target.value as WaktuMakan;
                      setAturanWaktuMakan(next);
                      const nextText = buildStandardDosageText(aturanFrekuensi, next, aturanCatatan);
                      setLangMap((prev) => ({ ...prev, id: { ...prev.id, text: nextText } }));
                    }}
                    disabled={isBusy}
                  >
                    <option value="sesudah">Sesudah makan</option>
                    <option value="sebelum">Sebelum makan</option>
                    <option value="saat">Saat makan</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="cat-aturan-catatan">Catatan Tambahan</label>
                  <input
                    id="cat-aturan-catatan"
                    type="text"
                    value={aturanCatatan}
                    onChange={(e) => {
                      const next = e.target.value;
                      setAturanCatatan(next);
                      const nextText = buildStandardDosageText(
                        aturanFrekuensi,
                        aturanWaktuMakan,
                        next
                      );
                      setLangMap((prev) => ({ ...prev, id: { ...prev.id, text: nextText } }));
                    }}
                    placeholder="Opsional, misal: Wajib dihabiskan"
                    maxLength={140}
                    disabled={isBusy}
                  />
                </div>
              </div>

              <div className="generated-rule-box">
                <span className="script-label">Pratinjau Kalimat Bahasa Indonesia</span>
                <p>{aturanTeksId}</p>
              </div>

              {hasDuplicateId && (
                <div className="alert-warn" role="alert">
                  Kode aturan <strong>{aturanId}</strong> sudah terdaftar. Gunakan kode lain atau
                  pilih Ubah pada tabel di bawah.
                </div>
              )}

              <div className="save-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleAutoTranslateAndGenerate}
                  disabled={isBusy}
                >
                  <Sparkles size={16} aria-hidden="true" />
                  <span>
                    {translating
                      ? 'Menerjemahkan…'
                      : isAnyAudioLoading
                        ? 'Membuat Audio…'
                        : 'Terjemahkan & Buat Audio'}
                  </span>
                </button>
                <span className="muted-xs">
                  Atau isi naskah tiap bahasa di bawah lalu unggah file .mp3 sendiri.
                </span>
              </div>

              {quotaFallbackNotice && (
                <div className="alert-warn" role="status">
                  Mode cadangan aktif: aturan pakai tetap bisa disimpan tanpa file MP3 baru. Di
                  halaman verifikasi QR dan halaman pasien, sistem otomatis menggunakan{' '}
                  <strong>Suara Browser</strong> saat file MP3 belum tersedia.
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

            <div className="catalog-audio-section">
              <div className="catalog-section-subhead">
                <h3>Naskah &amp; Audio Aturan Pakai (4 Bahasa)</h3>
                <p className="muted-sm">
                  Periksa teks terjemahan dan dengarkan pratinjau MP3 atau Suara Browser sebelum
                  menyimpan.
                </p>
              </div>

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
                      className={`catalog-lang-card ${isReady ? 'is-ready' : ''} ${
                        s.stale ? 'is-stale' : ''
                      }`}
                    >
                      <div className="catalog-lang-head">
                        <strong>{b.label}</strong>
                        <span className="mono muted-xs">
                          {s.sizeBytes > 0
                            ? formatBytes(s.sizeBytes)
                            : isReady
                              ? 'Audio siap'
                              : `${b.kode}/${aturanId || 'A1'}.mp3`}
                        </span>
                      </div>

                      <textarea
                        rows={3}
                        aria-label={`Naskah ${b.label}`}
                        value={s.text}
                        onChange={(e) => updateLangText(b.kode, e.target.value)}
                        placeholder={`Tulis aturan pakai dalam ${b.label}…`}
                        maxLength={420}
                        disabled={translating || s.loading || saving}
                      />

                      {s.stale && (
                        <p className="catalog-stale-note">
                          Naskah berubah — buat ulang audio agar pengucapan tetap sesuai.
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
                          {s.loading
                            ? 'Sedang menyiapkan audio…'
                            : 'Belum ada MP3 — gunakan Suara Browser atau unggah .mp3'}
                        </div>
                      )}

                      {s.error && (
                        <p className="catalog-lang-error" role="alert">
                          {s.error}
                        </p>
                      )}

                      <div className="lang-card-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => generateSingleAudio(b.kode)}
                          disabled={translating || s.loading || saving || !s.text.trim()}
                        >
                          <RefreshCw size={13} aria-hidden="true" />
                          <span>
                            {s.loading
                              ? 'Membuat…'
                              : s.base64
                                ? 'Buat Ulang'
                                : 'Buat MP3'}
                          </span>
                        </button>

                        {browserVoiceReady && (
                          <button
                            type="button"
                            className="btn btn-outline btn-xs"
                            onClick={() => handleToggleBrowserVoice(b.kode)}
                            disabled={translating || s.loading || saving || !s.text.trim()}
                          >
                            {speakingLang === b.kode ? (
                              <>
                                <Square size={12} aria-hidden="true" />
                                <span>Berhenti</span>
                              </>
                            ) : (
                              <>
                                <Volume2 size={13} aria-hidden="true" />
                                <span>Suara Browser</span>
                              </>
                            )}
                          </button>
                        )}

                        <label className="file-upload-btn">
                          <Upload size={13} aria-hidden="true" />
                          <span>{s.uploadedFile ? 'Ganti .mp3' : 'Unggah .mp3'}</span>
                          <input
                            type="file"
                            accept=".mp3,audio/mpeg"
                            onChange={(e) =>
                              handleFileUpload(b.kode, e.target.files?.[0] ?? null)
                            }
                            disabled={saving}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="save-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canSave}
                onClick={handleSave}
              >
                <Plus size={16} aria-hidden="true" />
                <span>
                  {saving
                    ? 'Menyimpan…'
                    : editingId
                      ? 'Simpan Perubahan Aturan'
                      : 'Simpan Aturan Pakai'}
                </span>
              </button>
              {!canSave && !isBusy && !hasDuplicateId && (
                <span className="muted-xs">
                  Lengkapi keempat naskah bahasa terlebih dahulu untuk menyimpan.
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Tabel Data */}
      <section
        className="card ws-card"
        aria-labelledby={mode === 'obat' ? 'catalog-obat-list-title' : 'catalog-aturan-list-title'}
      >
        <div className="table-toolbar">
          <div>
            <h2 id={mode === 'obat' ? 'catalog-obat-list-title' : 'catalog-aturan-list-title'}>
              {mode === 'obat'
                ? `Daftar Obat (${filteredObat.length})`
                : `Daftar Aturan Pakai (${filteredAturan.length})`}
            </h2>
            <p className="muted-sm">
              {mode === 'obat'
                ? 'Obat yang berstatus Aktif dapat dipilih saat mencetak stiker QR.'
                : 'Setiap aturan pakai dapat dilengkapi audio untuk empat bahasa.'}
            </p>
          </div>

          <div className="search-input-wrap">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label={mode === 'obat' ? 'Cari obat' : 'Cari aturan pakai'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={mode === 'obat' ? 'Cari kode atau nama obat…' : 'Cari kode atau aturan…'}
            />
          </div>
        </div>

        <div className="table-wrap">
          {mode === 'obat' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Nama Obat</th>
                  <th>Dosis &amp; Bentuk</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredObat.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="muted-sm empty-cell">
                      Belum ada data obat yang sesuai pencarian.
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
                          Ubah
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
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Paket</th>
                  <th>Kalimat Bahasa Indonesia</th>
                  <th>Audio</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredAturan.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted-sm empty-cell">
                      Belum ada data aturan pakai yang sesuai pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredAturan.map((a) => (
                    <tr key={a.id}>
                      <td className="mono">{a.id}</td>
                      <td className="nowrap">
                        {a.frekuensi} · {a.waktu_makan}
                      </td>
                      <td>{a.teks_id}</td>
                      <td className="nowrap">
                        <span className={hasUploadedAudio(a) ? 'status-ok' : 'status-neutral'}>
                          {hasUploadedAudio(a) ? 'Tersedia' : 'Bawaan'}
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
                          Ubah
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
          )}
        </div>
      </section>
    </div>
  );
}
