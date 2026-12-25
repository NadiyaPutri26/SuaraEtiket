import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createVerifiedEtiket,
  fetchEtiketList,
  updateEtiketAktif,
} from '../lib/supabase';
import {
  getPreferredLanguageCookie,
  readStoredTab,
  savePreferredLanguageCookie,
  writeStoredTab,
} from '../lib/clientStorage';
import { createChainedAudioController, type AudioPlayState } from '../lib/audioPlayer';
import {
  BAHASA_AKTIF,
  BAHASA_LABEL,
  getAturanText,
  getItemAudioUrl,
  hasCloudAudio,
  parseWaktuList,
  type AturanPakai,
  type BahasaKode,
  type Etiket,
  type Faskes,
  type Obat,
} from '../types';
import { CloudIcon, MoonIcon, SunIcon, WaktuMakanBadge } from '../components/MedicalIcons';
import { LabelSticker } from '../components/LabelSticker';
import { CatalogManager } from '../components/CatalogManager';

interface ApotekerPageProps {
  faskesList: Faskes[];
  obatList: Obat[];
  aturanList: AturanPakai[];
  userId: string;
  displayName: string;
  userEmail: string;
  onRefreshMasterData: () => Promise<void>;
  onSignOut: () => void;
}

export function ApotekerPage({
  faskesList,
  obatList,
  aturanList,
  userId,
  displayName,
  userEmail,
  onRefreshMasterData,
  onSignOut,
}: ApotekerPageProps) {
  const activeObatList = useMemo(() => obatList.filter((o) => o.aktif), [obatList]);
  const activeAturanList = useMemo(
    () => aturanList.filter((a) => a.aktif !== false),
    [aturanList]
  );

  const [activeTab, setActiveTab] = useState<'etiket' | 'katalog'>(() => readStoredTab());
  const [obatId, setObatId] = useState<string>(activeObatList[0]?.id ?? '');
  const [aturanId, setAturanId] = useState<string>(activeAturanList[0]?.id ?? '');
  const [bahasa, setBahasa] = useState<BahasaKode>(() => getPreferredLanguageCookie() ?? 'jv');

  // Gate verifikasi apoteker: checkbox hanya terbuka setelah kedua klip selesai diputar
  const [obatAudioPlayed, setObatAudioPlayed] = useState(false);
  const [aturanAudioPlayed, setAturanAudioPlayed] = useState(false);
  const [playingMode, setPlayingMode] = useState<'none' | 'obat' | 'aturan' | 'chain'>('none');
  const [chainStage, setChainStage] = useState<AudioPlayState>('idle');
  const [audioError, setAudioError] = useState('');
  const [verifiedChecked, setVerifiedChecked] = useState(false);

  const [etikets, setEtikets] = useState<Etiket[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [activeEtiket, setActiveEtiket] = useState<Etiket | null>(null);

  const audioCtrlRef = useRef(createChainedAudioController());

  // Simpan tab aktif ke localStorage (preferensi UI non-sensitif)
  useEffect(() => {
    writeStoredTab(activeTab);
  }, [activeTab]);

  // Sinkronkan pilihan dropdown jika data master berubah
  useEffect(() => {
    if (activeObatList.length > 0 && !activeObatList.some((o) => o.id === obatId)) {
      setObatId(activeObatList[0].id);
    }
  }, [activeObatList, obatId]);

  useEffect(() => {
    if (activeAturanList.length > 0 && !activeAturanList.some((a) => a.id === aturanId)) {
      setAturanId(activeAturanList[0].id);
    }
  }, [activeAturanList, aturanId]);

  const selectedObat = useMemo(
    () => activeObatList.find((o) => o.id === obatId) ?? activeObatList[0],
    [activeObatList, obatId]
  );
  const selectedAturan = useMemo(
    () => activeAturanList.find((a) => a.id === aturanId) ?? activeAturanList[0],
    [activeAturanList, aturanId]
  );
  const faskesAktif = faskesList[0] ?? {
    id: 'FSK-01',
    nama: 'Fasilitas Kesehatan SuaraEtiket',
    kode_faskes: 'PKM-SE-01',
  };

  const stopAudio = useCallback(() => {
    audioCtrlRef.current.stop();
    setPlayingMode('none');
    setChainStage('idle');
  }, []);

  function resetVerificationGate() {
    stopAudio();
    setObatAudioPlayed(false);
    setAturanAudioPlayed(false);
    setVerifiedChecked(false);
    setAudioError('');
    setSaveMessage('');
  }

  useEffect(() => {
    const ctrl = audioCtrlRef.current;
    return () => ctrl.stop();
  }, []);

  const refreshEtikets = useCallback(async () => {
    setListLoading(true);
    setListError('');
    try {
      const items = await fetchEtiketList();
      setEtikets(items);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Gagal memuat daftar etiket.');
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshEtikets();
  }, [refreshEtikets]);

  function handleLanguageChange(nextLang: BahasaKode) {
    setBahasa(nextLang);
    savePreferredLanguageCookie(nextLang);
    resetVerificationGate();
  }

  function handlePlayClip(type: 'obat' | 'aturan') {
    if (!selectedObat || !selectedAturan) return;
    setAudioError('');
    const id = type === 'obat' ? selectedObat.id : selectedAturan.id;
    const src =
      type === 'obat'
        ? getItemAudioUrl(selectedObat, bahasa)
        : getItemAudioUrl(selectedAturan, bahasa);
    setPlayingMode(type);

    audioCtrlRef.current.playSingle(src, {
      onEnd: () => {
        setPlayingMode('none');
        if (type === 'obat') setObatAudioPlayed(true);
        else setAturanAudioPlayed(true);
      },
      onError: () => {
        setPlayingMode('none');
        setAudioError(
          `Audio ${id}.mp3 (${BAHASA_LABEL[bahasa]}) belum tersedia. Lengkapi file MP3 di tab Katalog Obat & Aturan.`
        );
      },
    });
  }

  function handlePlaySequence() {
    if (!selectedObat || !selectedAturan) return;
    setAudioError('');
    const obatSrc = getItemAudioUrl(selectedObat, bahasa);
    const aturanSrc = getItemAudioUrl(selectedAturan, bahasa);
    setPlayingMode('chain');

    audioCtrlRef.current.playSequence(obatSrc, aturanSrc, {
      onStage: (stage) => {
        setChainStage(stage);
        if (stage === 'aturan') setObatAudioPlayed(true);
        if (stage === 'done') {
          setObatAudioPlayed(true);
          setAturanAudioPlayed(true);
          setPlayingMode('none');
        }
        if (stage === 'error') {
          setPlayingMode('none');
        }
      },
      onError: () => {
        setAudioError(
          `Audio ${BAHASA_LABEL[bahasa]} belum tersedia atau gagal dimuat. Pastikan MP3 sudah diunggah atau dibuat di tab Katalog Obat & Aturan.`
        );
      },
    });
  }

  async function handleCatalogChanged(kind?: 'obat' | 'aturan', focusId?: string) {
    await onRefreshMasterData();
    if (kind === 'obat' && focusId) setObatId(focusId);
    if (kind === 'aturan' && focusId) setAturanId(focusId);
    resetVerificationGate();
  }

  const canVerify = obatAudioPlayed && aturanAudioPlayed;
  const canSave = canVerify && verifiedChecked && !saving;

  async function handleSaveAndGenerate() {
    if (!canSave || !selectedObat || !selectedAturan) return;
    setSaving(true);
    setSaveMessage('');
    try {
      const created = await createVerifiedEtiket({
        faskes_id: faskesAktif.id,
        obat_id: selectedObat.id,
        aturan_id: selectedAturan.id,
        bahasa,
        dibuat_oleh: userId,
      });
      setActiveEtiket(created);
      setSaveMessage(`Etiket #${created.token.slice(0, 8)} terverifikasi dan tersimpan di Supabase.`);
      await refreshEtikets();
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : 'Gagal menyimpan etiket.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleAktif(item: Etiket) {
    setListError('');
    try {
      const nextAktif = !item.aktif;
      await updateEtiketAktif(item.token, nextAktif, userId);
      if (activeEtiket?.token === item.token) {
        setActiveEtiket((prev) => (prev ? { ...prev, aktif: nextAktif } : null));
      }
      await refreshEtikets();
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Gagal memperbarui status etiket.');
    }
  }

  function buildQrUrl(etiket: Etiket): string {
    return `${window.location.origin}/#/e/${encodeURIComponent(etiket.token)}`;
  }

  const qrUrl = activeEtiket ? buildQrUrl(activeEtiket) : '';
  const activeObatRef = activeEtiket
    ? obatList.find((o) => o.id === activeEtiket.obat_id) ?? selectedObat
    : selectedObat;
  const activeAturanRef = activeEtiket
    ? aturanList.find((a) => a.id === activeEtiket.aturan_id) ?? selectedAturan
    : selectedAturan;

  return (
    <div className="workspace">
      <header className="topbar no-print">
        <div className="container topbar-inner">
          <a className="brand-mark" href="#/">
            SuaraEtiket
          </a>
          <div className="topbar-meta">
            <span>{displayName || userEmail}</span>
            <span aria-hidden="true">·</span>
            <span>{faskesAktif.nama}</span>
          </div>
          <div className="topbar-actions">
            <a href="#/" className="btn-link-inline">
              Beranda
            </a>
            <button type="button" className="btn btn-outline btn-sm" onClick={onSignOut}>
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="container page-pad" id="konten-utama">
        <div className="page-head no-print">
          <div>
            <h1>
              {activeTab === 'etiket'
                ? 'Verifikasi & Cetak Etiket QR'
                : 'Katalog Obat & Aturan Pakai'}
            </h1>
            <p className="muted-sm">
              {activeTab === 'etiket'
                ? 'Pilih obat, aturan pakai, dan bahasa, dengarkan kedua audio hingga selesai, lalu cetak stiker 50×30 mm.'
                : 'Kelola obat dan aturan pakai (CRUD) dalam mode Otomatis atau Manual langsung ke Supabase.'}
            </p>
          </div>
          <p className="verification-note-text">Wajib diverifikasi apoteker</p>
        </div>

        <div className="workspace-tabs no-print" role="tablist" aria-label="Menu dasbor apoteker">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'etiket'}
            className={`workspace-tab ${activeTab === 'etiket' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('etiket')}
          >
            Terbitkan QR Etiket
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'katalog'}
            className={`workspace-tab ${activeTab === 'katalog' ? 'is-active' : ''}`}
            onClick={() => {
              stopAudio();
              setActiveTab('katalog');
            }}
          >
            Katalog Obat &amp; Aturan ({obatList.length + aturanList.length})
          </button>
        </div>

        {activeTab === 'katalog' ? (
          <CatalogManager
            obatList={obatList}
            aturanList={aturanList}
            onCatalogChanged={handleCatalogChanged}
          />
        ) : !selectedObat || !selectedAturan ? (
          <section className="card" role="status">
            <h2>Katalog Masih Kosong</h2>
            <p className="muted-sm" style={{ marginTop: '0.4rem' }}>
              Tambahkan minimal satu obat dan satu aturan pakai pada tab{' '}
              <strong>Katalog Obat &amp; Aturan</strong> terlebih dahulu.
            </p>
            <div style={{ marginTop: '1rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveTab('katalog')}
              >
                Buka Katalog Obat &amp; Aturan
              </button>
            </div>
          </section>
        ) : (
          <>
            <div className="apoteker-grid">
              <section className="card no-print" aria-labelledby="section-pilih-title">
                <h2 id="section-pilih-title">1. Obat, Aturan Pakai &amp; Bahasa</h2>

                <div className="form-grid-3">
                  <div className="field">
                    <label htmlFor="sel-obat">Obat</label>
                    <select
                      id="sel-obat"
                      value={obatId}
                      onChange={(e) => {
                        setObatId(e.target.value);
                        resetVerificationGate();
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
                    <label htmlFor="sel-aturan">Aturan Pakai</label>
                    <select
                      id="sel-aturan"
                      value={aturanId}
                      onChange={(e) => {
                        setAturanId(e.target.value);
                        resetVerificationGate();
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
                    <label htmlFor="sel-bahasa">Bahasa Audio</label>
                    <select
                      id="sel-bahasa"
                      value={bahasa}
                      onChange={(e) => handleLanguageChange(e.target.value as BahasaKode)}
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
                      {selectedObat.nama} {selectedObat.dosis} ({selectedObat.bentuk})
                    </strong>
                    <WaktuMakanBadge waktu={selectedAturan.waktu_makan} />
                  </div>

                  <div className="time-icons-row" aria-label="Jadwal waktu minum">
                    {(() => {
                      const waktuAktif = parseWaktuList(selectedAturan);
                      return (
                        <>
                          <div className={`time-slot ${waktuAktif.includes('pagi') ? 'is-on is-pagi' : ''}`}>
                            <SunIcon className="icon-md" />
                            <span>Pagi</span>
                          </div>
                          <div className={`time-slot ${waktuAktif.includes('siang') ? 'is-on is-siang' : ''}`}>
                            <CloudIcon className="icon-md" />
                            <span>Siang</span>
                          </div>
                          <div className={`time-slot ${waktuAktif.includes('malam') ? 'is-on is-malam' : ''}`}>
                            <MoonIcon className="icon-md" />
                            <span>Malam</span>
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  <div className="script-preview">
                    <span className="script-label">Naskah {BAHASA_LABEL[bahasa]}</span>
                    <p className="script-regional">{getAturanText(selectedAturan, bahasa)}</p>
                    <span className="script-label">Arti Bahasa Indonesia</span>
                    <p className="script-id">{selectedAturan.teks_id}</p>
                  </div>
                </div>

                <div className="verify-audio-panel">
                  <div className="panel-title-row">
                    <h3>2. Dengarkan Klip Audio Wajib</h3>
                    <div className="audio-toolbar">
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        onClick={handlePlaySequence}
                        aria-live="polite"
                      >
                        {playingMode === 'chain'
                          ? chainStage === 'obat'
                            ? 'Memutar obat…'
                            : 'Memutar aturan…'
                          : 'Putar Berurutan'}
                      </button>
                      {playingMode !== 'none' && (
                        <button type="button" className="btn btn-outline btn-xs" onClick={stopAudio}>
                          Berhenti
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="audio-check-grid">
                    <div className={`audio-step ${obatAudioPlayed ? 'is-done' : ''}`}>
                      <div>
                        <strong>Klip Obat ({selectedObat.id}.mp3)</strong>
                        <span className="mono muted-xs">
                          {hasCloudAudio(selectedObat) ? 'MP3 Storage · ' : 'Lokal · '}
                          {bahasa}/{selectedObat.id}.mp3
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handlePlayClip('obat')}
                      >
                        {playingMode === 'obat'
                          ? 'Memutar…'
                          : obatAudioPlayed
                            ? 'Putar Ulang (Selesai)'
                            : 'Putar Audio Obat'}
                      </button>
                    </div>

                    <div className={`audio-step ${aturanAudioPlayed ? 'is-done' : ''}`}>
                      <div>
                        <strong>Klip Aturan ({selectedAturan.id}.mp3)</strong>
                        <span className="mono muted-xs">
                          {hasCloudAudio(selectedAturan) ? 'MP3 Storage · ' : 'Lokal · '}
                          {bahasa}/{selectedAturan.id}.mp3
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handlePlayClip('aturan')}
                      >
                        {playingMode === 'aturan'
                          ? 'Memutar…'
                          : aturanAudioPlayed
                            ? 'Putar Ulang (Selesai)'
                            : 'Putar Audio Aturan'}
                      </button>
                    </div>
                  </div>

                  {audioError && (
                    <div className="alert-danger" role="alert">
                      {audioError}
                    </div>
                  )}

                  <label className={`verify-checkbox ${!canVerify ? 'is-locked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={verifiedChecked}
                      disabled={!canVerify}
                      onChange={(e) => setVerifiedChecked(e.target.checked)}
                    />
                    <span>
                      Sudah saya verifikasi — nama obat, dosis, dan audio {BAHASA_LABEL[bahasa]}{' '}
                      sesuai resep.
                    </span>
                  </label>

                  <div className="save-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!canSave}
                      onClick={handleSaveAndGenerate}
                    >
                      {saving ? 'Menyimpan…' : 'Simpan & Generate QR'}
                    </button>
                    <span className="muted-xs" aria-live="polite">
                      {!canVerify
                        ? 'Dengarkan kedua klip audio untuk membuka verifikasi.'
                        : !verifiedChecked
                          ? 'Centang verifikasi apoteker untuk menyimpan etiket.'
                          : 'Siap menerbitkan kode QR token acak.'}
                    </span>
                  </div>

                  {saveMessage && (
                    <div className="alert-ok" role="status">
                      {saveMessage}
                    </div>
                  )}
                </div>
              </section>

              <section className="card print-panel" aria-labelledby="section-qr-title">
                <h2 id="section-qr-title" className="no-print">
                  3. Stiker Thermal 50×30 mm
                </h2>

                {activeEtiket && activeObatRef && activeAturanRef ? (
                  <>
                    <div className="print-target">
                      <LabelSticker
                        url={qrUrl}
                        obat={activeObatRef}
                        aturan={activeAturanRef}
                        bahasa={activeEtiket.bahasa}
                        token={activeEtiket.token}
                      />
                    </div>

                    <div className="qr-url-box no-print">
                      <span className="muted-xs">URL QR (token acak, tanpa data pribadi pasien):</span>
                      <code className="mono">{qrUrl}</code>
                    </div>

                    <div className="print-actions no-print">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => window.print()}
                      >
                        Cetak Stiker 50×30 mm
                      </button>
                      <a className="btn btn-outline" href={`#/e/${activeEtiket.token}`}>
                        Buka Halaman Pasien
                      </a>
                    </div>
                  </>
                ) : (
                  <div className="empty-sticker no-print">
                    <p>
                      Belum ada QR yang dipilih. Dengarkan kedua audio, centang verifikasi, lalu
                      klik <strong>Simpan &amp; Generate QR</strong>.
                    </p>
                  </div>
                )}

                <p className="field-hint no-print">
                  Saat mencetak, stiker berformat <strong>50×30 mm</strong> berisi QR, nama obat,
                  dan aturan pakai tebal.
                </p>
              </section>
            </div>

            <section className="card section-gap no-print" aria-labelledby="section-list-title">
              <div className="panel-title-row">
                <div>
                  <h2 id="section-list-title">Daftar Etiket Tersimpan</h2>
                  <p className="muted-sm">
                    Hanya menyimpan token acak, obat, aturan pakai, bahasa, dan status verifikasi.
                  </p>
                </div>
                <button type="button" className="btn btn-outline btn-xs" onClick={refreshEtikets}>
                  Muat Ulang
                </button>
              </div>

              {listLoading ? (
                <p className="muted-sm">Memuat daftar etiket…</p>
              ) : listError ? (
                <div className="alert-danger" role="alert">
                  {listError}
                </div>
              ) : etikets.length === 0 ? (
                <p className="muted-sm">Belum ada etiket yang dibuat.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Token</th>
                        <th>Obat</th>
                        <th>Aturan</th>
                        <th>Bahasa</th>
                        <th>Verifikasi</th>
                        <th>Status</th>
                        <th className="text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {etikets.map((item) => {
                        const o = obatList.find((x) => x.id === item.obat_id);
                        const a = aturanList.find((x) => x.id === item.aturan_id);
                        return (
                          <tr key={item.token}>
                            <td className="mono">{item.token.slice(0, 12)}…</td>
                            <td>
                              <strong>{o ? `${o.nama} ${o.dosis}` : item.obat_id}</strong>
                            </td>
                            <td>{a ? `${a.id} · ${a.frekuensi}` : item.aturan_id}</td>
                            <td>{BAHASA_LABEL[item.bahasa]}</td>
                            <td>{item.verified_by_pharmacist ? 'Apoteker' : 'Belum'}</td>
                            <td>
                              <span className={item.aktif ? 'status-ok' : 'status-off'}>
                                {item.aktif ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                            <td className="text-right row-actions">
                              <button
                                type="button"
                                className="btn-link-inline"
                                onClick={() => setActiveEtiket(item)}
                              >
                                Lihat QR
                              </button>
                              {item.aktif && (
                                <a className="btn-link-inline" href={`#/e/${item.token}`}>
                                  Pasien
                                </a>
                              )}
                              <button
                                type="button"
                                className={`btn-link-inline ${item.aktif ? 'btn-link-danger' : ''}`}
                                onClick={() => handleToggleAktif(item)}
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
          </>
        )}
      </main>
    </div>
  );
}
