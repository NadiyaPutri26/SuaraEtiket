import { useEffect, useMemo, useState } from 'react';
import { Printer, RefreshCw, Search, X } from 'lucide-react';
import {
  BAHASA_AKTIF,
  BAHASA_LABEL,
  formatFrekuensi,
  isSafeAudioUrl,
  type AturanPakai,
  type BahasaKode,
  type Etiket,
  type NotifikasiItem,
  type Obat,
} from '../types';
import { isBrowserVoiceSupported } from '../lib/audioPlayer';
import { LabelSticker } from '../components/LabelSticker';
import type { WorkspaceView } from './ApotekerPage';

type PeriodFilter = '7d' | '30d' | 'all';
type MonitorTab = 'qr' | 'audio' | 'log';
type StatusFilter = 'all' | 'active' | 'inactive';

interface BerandaPageProps {
  etikets: Etiket[];
  etiketsLoading: boolean;
  etiketsError: string;
  obatList: Obat[];
  aturanList: AturanPakai[];
  notifications: NotifikasiItem[];
  showTicketCodeOnSticker: boolean;
  onRefreshEtikets: () => void;
  onToggleEtiketAktif: (item: Etiket) => void;
  onNavigateView: (view: WorkspaceView) => void;
}

const BUILTIN_ATURAN_AUDIO: Record<BahasaKode, ReadonlySet<string>> = {
  id: new Set(),
  jv: new Set(['A1', 'A2', 'A3', 'A4']),
  su: new Set(['A1', 'A2', 'A3', 'A4']),
  mad: new Set(['A1', 'A2', 'A3', 'A4']),
};

const SERIES_META = [
  { key: 'qr', label: 'Etiket QR', color: '#0f3d1e' },
  { key: 'obat', label: 'Obat', color: '#3e8e41' },
  { key: 'aturan', label: 'Aturan Pakai', color: '#c96a08' },
] as const;

type SeriesKey = (typeof SERIES_META)[number]['key'];

const KATEGORI_LABEL: Record<NotifikasiItem['kategori'], string> = {
  obat: 'Obat',
  aturan: 'Aturan',
  etiket: 'Etiket QR',
  profil: 'Profil',
  pengaturan: 'Pengaturan',
  sistem: 'Sistem',
};

function getAudioSlotState(
  aturan: AturanPakai,
  bahasa: BahasaKode
): 'uploaded' | 'builtin' | 'browser' {
  const uploaded =
    bahasa === 'id'
      ? aturan.audio_id_url
      : bahasa === 'jv'
        ? aturan.audio_jv_url
        : bahasa === 'su'
          ? aturan.audio_su_url
          : aturan.audio_mad_url;
  if (isSafeAudioUrl(uploaded)) return 'uploaded';
  if (BUILTIN_ATURAN_AUDIO[bahasa].has(aturan.id.toUpperCase())) return 'builtin';
  return 'browser';
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${dt.getDate()} ${MONTH_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
}

function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${dt.getDate()} ${MONTH_SHORT[dt.getMonth()]} · ${hh}:${mm}`;
}

interface ChartBucket {
  key: string;
  label: string;
  shortLabel: string;
  qr: number;
  obat: number;
  aturan: number;
}

function buildProgressBuckets(
  period: PeriodFilter,
  etikets: Etiket[],
  obatList: Obat[],
  aturanList: AturanPakai[]
): { buckets: ChartBucket[]; totalInRange: number; undatedCount: number } {
  const parseTs = (raw?: string): Date | null => {
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  let undatedCount = 0;
  for (const item of [...etikets, ...obatList, ...aturanList]) {
    if (!parseTs(item.created_at)) undatedCount += 1;
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  if (period === '7d' || period === '30d') {
    const days = period === '7d' ? 7 : 30;
    const map = new Map<string, ChartBucket>();
    const buckets: ChartBucket[] = [];

    for (let i = days - 1; i >= 0; i -= 1) {
      const dt = new Date(now);
      dt.setDate(now.getDate() - i);
      const key = toDayKey(dt);
      const fullLabel = `${dt.getDate()} ${MONTH_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
      const shortLabel =
        days === 7
          ? `${dt.getDate()} ${MONTH_SHORT[dt.getMonth()]}`
          : i === 0 || i === days - 1 || i % 5 === 0
            ? `${dt.getDate()}/${dt.getMonth() + 1}`
            : '';
      const bucket: ChartBucket = { key, label: fullLabel, shortLabel, qr: 0, obat: 0, aturan: 0 };
      map.set(key, bucket);
      buckets.push(bucket);
    }

    const increment = (raw: string | undefined, field: SeriesKey) => {
      const dt = parseTs(raw);
      if (!dt) return;
      const bucket = map.get(toDayKey(dt));
      if (bucket) bucket[field] += 1;
    };

    etikets.forEach((e) => increment(e.created_at, 'qr'));
    obatList.forEach((o) => increment(o.created_at, 'obat'));
    aturanList.forEach((a) => increment(a.created_at, 'aturan'));

    const totalInRange = buckets.reduce((acc, b) => acc + b.qr + b.obat + b.aturan, 0);
    return { buckets, totalInRange, undatedCount };
  }

  // Period: 'all' — group by month across actual timestamps
  const monthMap = new Map<string, ChartBucket>();
  const touchMonth = (dt: Date): ChartBucket => {
    const key = toMonthKey(dt);
    let existing = monthMap.get(key);
    if (!existing) {
      const label = `${MONTH_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
      existing = {
        key,
        label,
        shortLabel: label,
        qr: 0,
        obat: 0,
        aturan: 0,
      };
      monthMap.set(key, existing);
    }
    return existing;
  };

  etikets.forEach((e) => {
    const dt = parseTs(e.created_at);
    if (dt) touchMonth(dt).qr += 1;
  });
  obatList.forEach((o) => {
    const dt = parseTs(o.created_at);
    if (dt) touchMonth(dt).obat += 1;
  });
  aturanList.forEach((a) => {
    const dt = parseTs(a.created_at);
    if (dt) touchMonth(dt).aturan += 1;
  });

  const sorted = Array.from(monthMap.values()).sort((a, b) => a.key.localeCompare(b.key));
  const totalInRange = sorted.reduce((acc, b) => acc + b.qr + b.obat + b.aturan, 0);
  return { buckets: sorted, totalInRange, undatedCount };
}

export function BerandaPage({
  etikets,
  etiketsLoading,
  etiketsError,
  obatList,
  aturanList,
  notifications,
  showTicketCodeOnSticker,
  onRefreshEtikets,
  onToggleEtiketAktif,
  onNavigateView,
}: BerandaPageProps) {
  const [period, setPeriod] = useState<PeriodFilter>('30d');
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    qr: true,
    obat: true,
    aturan: true,
  });
  const [hoveredBucket, setHoveredBucket] = useState<number | null>(null);
  const [monitorTab, setMonitorTab] = useState<MonitorTab>('qr');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [previewEtiket, setPreviewEtiket] = useState<Etiket | null>(null);

  useEffect(() => {
    if (!previewEtiket) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewEtiket(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewEtiket]);

  const activeQrCount = useMemo(() => etikets.filter((e) => e.aktif).length, [etikets]);
  const inactiveQrCount = etikets.length - activeQrCount;
  const activeObatCount = useMemo(() => obatList.filter((o) => o.aktif).length, [obatList]);
  const activeAturanList = useMemo(
    () => aturanList.filter((a) => a.aktif !== false),
    [aturanList]
  );

  const audioStats = useMemo(() => {
    const totalSlots = activeAturanList.length * BAHASA_AKTIF.length;
    let uploadedSlots = 0;
    let builtinSlots = 0;
    let browserSlots = 0;
    for (const aturan of activeAturanList) {
      for (const b of BAHASA_AKTIF) {
        const state = getAudioSlotState(aturan, b.kode);
        if (state === 'uploaded') uploadedSlots += 1;
        else if (state === 'builtin') builtinSlots += 1;
        else browserSlots += 1;
      }
    }
    return {
      totalSlots,
      mp3Ready: uploadedSlots + builtinSlots,
      uploadedSlots,
      builtinSlots,
      browserSlots,
    };
  }, [activeAturanList]);

  const browserVoiceReady = isBrowserVoiceSupported();

  const chartData = useMemo(
    () => buildProgressBuckets(period, etikets, obatList, aturanList),
    [period, etikets, obatList, aturanList]
  );

  const activeSeries = useMemo(
    () => SERIES_META.filter((s) => visibleSeries[s.key]),
    [visibleSeries]
  );

  const maxBucketVal = useMemo(() => {
    let max = 0;
    for (const b of chartData.buckets) {
      for (const s of activeSeries) {
        if (b[s.key] > max) max = b[s.key];
      }
    }
    return Math.max(max, 4);
  }, [chartData.buckets, activeSeries]);

  const yTicks = useMemo(() => {
    const top = maxBucketVal <= 4 ? 4 : Math.ceil(maxBucketVal / 2) * 2;
    const step = Math.max(1, Math.round(top / 4));
    const vals: number[] = [];
    for (let v = 0; v <= top; v += step) vals.push(v);
    if (vals[vals.length - 1] < top) vals.push(top);
    return vals;
  }, [maxBucketVal]);

  const yMax = yTicks[yTicks.length - 1] || 4;

  const langBreakdown = useMemo(() => {
    const counts: Record<BahasaKode, number> = { id: 0, jv: 0, su: 0, mad: 0 };
    for (const e of etikets) {
      counts[e.bahasa] = (counts[e.bahasa] || 0) + 1;
    }
    return BAHASA_AKTIF.map((b) => ({
      kode: b.kode,
      label: b.label,
      count: counts[b.kode],
      pct: etikets.length > 0 ? Math.round((counts[b.kode] / etikets.length) * 100) : 0,
    }));
  }, [etikets]);

  const filteredEtikets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return etikets.filter((item) => {
      if (statusFilter === 'active' && !item.aktif) return false;
      if (statusFilter === 'inactive' && item.aktif) return false;
      if (!q) return true;
      const o = obatList.find((x) => x.id === item.obat_id);
      const a = aturanList.find((x) => x.id === item.aturan_id);
      const hay = [
        item.token,
        item.obat_id,
        o?.nama ?? '',
        o?.dosis ?? '',
        item.aturan_id,
        a?.frekuensi ?? '',
        BAHASA_LABEL[item.bahasa],
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [etikets, searchQuery, statusFilter, obatList, aturanList]);

  const recentLogs = useMemo(() => notifications.slice(0, 15), [notifications]);

  function toggleSeries(key: SeriesKey) {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.qr && !next.obat && !next.aturan) return prev;
      return next;
    });
  }

  const previewObat = previewEtiket
    ? obatList.find((o) => o.id === previewEtiket.obat_id)
    : undefined;
  const previewAturan = previewEtiket
    ? aturanList.find((a) => a.id === previewEtiket.aturan_id)
    : undefined;
  const previewUrl = previewEtiket
    ? `${window.location.origin}/#/e/${encodeURIComponent(previewEtiket.token)}`
    : '';

  // Chart SVG dimensions
  const svgW = 760;
  const svgH = 250;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const bucketCount = Math.max(chartData.buckets.length, 1);
  const slotW = plotW / bucketCount;
  const groupW = Math.min(slotW * 0.72, activeSeries.length * 26);
  const barGap = activeSeries.length > 1 ? 3 : 0;
  const barW = Math.max(
    4,
    (groupW - barGap * (activeSeries.length - 1)) / Math.max(activeSeries.length, 1)
  );

  const activeTooltipBucket =
    hoveredBucket !== null && chartData.buckets[hoveredBucket]
      ? chartData.buckets[hoveredBucket]
      : null;

  return (
    <div className="stack-lg">
      {/* 1. Ringkasan 4 Metrik */}
      <section className="kpi-strip no-print" aria-label="Ringkasan data ruang kerja">
        <div className="kpi-item">
          <span className="kpi-label">QR Aktif</span>
          <strong className="kpi-value">{activeQrCount}</strong>
          <span className="kpi-meta">Dari {etikets.length} etiket diterbitkan</span>
        </div>
        <div className="kpi-item">
          <span className="kpi-label">Obat Aktif</span>
          <strong className="kpi-value">{activeObatCount}</strong>
          <span className="kpi-meta">Dari {obatList.length} data obat terdaftar</span>
        </div>
        <div className="kpi-item">
          <span className="kpi-label">Aturan Pakai</span>
          <strong className="kpi-value">{activeAturanList.length}</strong>
          <span className="kpi-meta">Dari {aturanList.length} paket aturan</span>
        </div>
        <div className="kpi-item">
          <span className="kpi-label">Kesiapan Audio</span>
          <strong className="kpi-value">
            {audioStats.mp3Ready} / {audioStats.totalSlots}
          </strong>
          <span className="kpi-meta">
            {browserVoiceReady
              ? 'File MP3 siap · suara browser aktif'
              : 'Slot aturan × 4 bahasa'}
          </span>
        </div>
      </section>

      {/* 2. Grafik Kemajuan Gabungan */}
      <section className="card ws-card chart-card no-print" aria-labelledby="chart-title">
        <div className="chart-head">
          <div>
            <h2 id="chart-title">Grafik Kemajuan Data</h2>
            <p className="muted-sm">
              Penambahan etiket QR, data obat, dan aturan pakai berdasarkan tanggal dibuat.
            </p>
          </div>
          <div className="segmented-inline" role="group" aria-label="Periode grafik">
            {(
              [
                { id: '7d', label: '7 Hari' },
                { id: '30d', label: '30 Hari' },
                { id: 'all', label: 'Semua' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`seg-btn ${period === opt.id ? 'is-active' : ''}`}
                aria-pressed={period === opt.id}
                onClick={() => {
                  setPeriod(opt.id);
                  setHoveredBucket(null);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="chart-legend" role="group" aria-label="Filter seri grafik">
          {SERIES_META.map((series) => {
            const on = visibleSeries[series.key];
            return (
              <button
                key={series.key}
                type="button"
                className={`chart-legend-btn ${on ? 'is-on' : 'is-off'}`}
                aria-pressed={on}
                onClick={() => toggleSeries(series.key)}
              >
                <span
                  className="chart-swatch"
                  style={{ backgroundColor: on ? series.color : '#c7d1c3' }}
                  aria-hidden="true"
                />
                <span>{series.label}</span>
              </button>
            );
          })}
        </div>

        {chartData.buckets.length === 0 || chartData.totalInRange === 0 ? (
          <div className="chart-empty">
            <p>
              {period === 'all'
                ? 'Belum ada data bertanggal untuk ditampilkan pada grafik.'
                : `Belum ada penambahan QR, obat, atau aturan pakai dalam ${
                    period === '7d' ? '7 hari' : '30 hari'
                  } terakhir.`}
            </p>
            {period !== 'all' && (
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() => setPeriod('all')}
              >
                Lihat Semua Periode
              </button>
            )}
          </div>
        ) : (
          <div className="chart-svg-wrap" onMouseLeave={() => setHoveredBucket(null)}>
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="chart-svg"
              role="img"
              aria-label="Grafik batang gabungan jumlah pembuatan etiket QR, obat, dan aturan pakai"
            >
              {/* Gridlines & Y-axis labels */}
              {yTicks.map((tick) => {
                const y = padT + plotH - (tick / yMax) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      x2={svgW - padR}
                      y1={y}
                      y2={y}
                      stroke={tick === 0 ? '#b4c3ac' : '#e6ece3'}
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#4b5d50"
                      className="chart-tick"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {chartData.buckets.map((bucket, i) => {
                const xStart = padL + i * slotW;
                const xGroup = xStart + (slotW - groupW) / 2;
                const isHovered = hoveredBucket === i;
                return (
                  <g
                    key={bucket.key}
                    onMouseEnter={() => setHoveredBucket(i)}
                    onFocus={() => setHoveredBucket(i)}
                    tabIndex={0}
                    aria-label={`${bucket.label}: ${bucket.qr} QR, ${bucket.obat} obat, ${bucket.aturan} aturan pakai`}
                  >
                    <rect
                      x={xStart}
                      y={padT}
                      width={slotW}
                      height={plotH}
                      fill={isHovered ? 'rgba(15, 61, 30, 0.05)' : 'transparent'}
                    />
                    {activeSeries.map((series, sIdx) => {
                      const val = bucket[series.key];
                      const h = val > 0 ? Math.max(2, (val / yMax) * plotH) : 0;
                      const x = xGroup + sIdx * (barW + barGap);
                      const y = padT + plotH - h;
                      return (
                        <rect
                          key={series.key}
                          x={x}
                          y={y}
                          width={barW}
                          height={h}
                          rx="2"
                          fill={series.color}
                        />
                      );
                    })}
                    {bucket.shortLabel && (
                      <text
                        x={xStart + slotW / 2}
                        y={svgH - 12}
                        textAnchor="middle"
                        fontSize="10.5"
                        fill="#4b5d50"
                        className="chart-tick"
                      >
                        {bucket.shortLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {activeTooltipBucket && (
              <div className="chart-tooltip" role="status">
                <strong>{activeTooltipBucket.label}</strong>
                <div className="chart-tooltip-rows">
                  {activeSeries.map((series) => (
                    <span key={series.key}>
                      <span
                        className="chart-swatch"
                        style={{ backgroundColor: series.color }}
                        aria-hidden="true"
                      />
                      {series.label}: <strong>{activeTooltipBucket[series.key]}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {chartData.undatedCount > 0 && (
          <p className="muted-xs">
            {chartData.undatedCount} data lama tidak memiliki penanda waktu sehingga tidak masuk ke
            sumbu tanggal.
          </p>
        )}
      </section>

      {/* 3. Daftar Monitoring */}
      <section className="card ws-card no-print" aria-labelledby="monitor-title">
        <div className="panel-title-row">
          <div>
            <h2 id="monitor-title">Daftar Monitoring</h2>
            <p className="muted-sm">
              Pantau sebaran status QR, kelengkapan audio empat bahasa, dan aktivitas terbaru.
            </p>
          </div>
          <div className="segmented-inline monitor-tabs" role="tablist" aria-label="Kategori monitoring">
            <button
              type="button"
              role="tab"
              aria-selected={monitorTab === 'qr'}
              className={`seg-btn ${monitorTab === 'qr' ? 'is-active' : ''}`}
              onClick={() => setMonitorTab('qr')}
            >
              Status QR
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={monitorTab === 'audio'}
              className={`seg-btn ${monitorTab === 'audio' ? 'is-active' : ''}`}
              onClick={() => setMonitorTab('audio')}
            >
              Kelengkapan Audio
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={monitorTab === 'log'}
              className={`seg-btn ${monitorTab === 'log' ? 'is-active' : ''}`}
              onClick={() => setMonitorTab('log')}
            >
              Log Aktivitas
            </button>
          </div>
        </div>

        {monitorTab === 'qr' ? (
          <div className="monitor-body">
            <div className="monitor-summary-row">
              <div>
                <span className="muted-xs">Aktif</span>
                <strong className="monitor-big-num">{activeQrCount}</strong>
              </div>
              <div>
                <span className="muted-xs">Nonaktif</span>
                <strong className="monitor-big-num">{inactiveQrCount}</strong>
              </div>
              <div>
                <span className="muted-xs">Total Etiket</span>
                <strong className="monitor-big-num">{etikets.length}</strong>
              </div>
            </div>

            {inactiveQrCount > 0 && (
              <div className="alert-warn">
                Terdapat <strong>{inactiveQrCount} etiket QR nonaktif</strong>. Pasien yang memindai
                kode tersebut akan melihat pemberitahuan bahwa etiket sudah tidak berlaku.
              </div>
            )}

            <div className="lang-dist-list">
              {langBreakdown.map((item) => (
                <div key={item.kode} className="lang-dist-row">
                  <div className="lang-dist-label">
                    <strong>{item.label}</strong>
                    <span className="mono muted-xs">
                      {item.count} QR ({item.pct}%)
                    </span>
                  </div>
                  <div className="lang-dist-track" aria-hidden="true">
                    <div
                      className="lang-dist-fill"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : monitorTab === 'audio' ? (
          <div className="monitor-body">
            <div className="monitor-audio-head">
              <p className="muted-sm">
                <strong>{audioStats.uploadedSlots}</strong> unggahan MP3 ·{' '}
                <strong>{audioStats.builtinSlots}</strong> bawaan ·{' '}
                <strong>{audioStats.browserSlots}</strong> menggunakan cadangan suara browser.
              </p>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() => onNavigateView('aturan')}
              >
                Kelola Aturan
              </button>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Kode</th>
                    <th>Paket Aturan</th>
                    <th>ID</th>
                    <th>JV</th>
                    <th>SU</th>
                    <th>MAD</th>
                  </tr>
                </thead>
                <tbody>
                  {aturanList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-cell muted-sm">
                        Belum ada aturan pakai terdaftar.
                      </td>
                    </tr>
                  ) : (
                    aturanList.map((aturan) => (
                      <tr key={aturan.id}>
                        <td className="mono">{aturan.id}</td>
                        <td>
                          <strong>{formatFrekuensi(aturan.frekuensi)}</strong> · {aturan.waktu_makan}{' '}
                          makan
                        </td>
                        {BAHASA_AKTIF.map((b) => {
                          const state = getAudioSlotState(aturan, b.kode);
                          return (
                            <td key={b.kode} className="nowrap">
                              <span
                                className={
                                  state === 'uploaded' || state === 'builtin'
                                    ? 'status-ok'
                                    : 'status-warn'
                                }
                              >
                                {state === 'uploaded'
                                  ? 'MP3'
                                  : state === 'builtin'
                                    ? 'Bawaan'
                                    : 'Browser'}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="monitor-body">
            {recentLogs.length === 0 ? (
              <p className="muted-sm" style={{ paddingBlock: '1rem' }}>
                Belum ada aktivitas terbaru yang tercatat.
              </p>
            ) : (
              <ul className="log-list">
                {recentLogs.map((log) => (
                  <li key={log.id} className="log-row">
                    <div className="log-row-meta">
                      <span className="log-cat">{KATEGORI_LABEL[log.kategori]}</span>
                      <span className="muted-xs mono">{formatDateTime(log.created_at)}</span>
                    </div>
                    <strong>{log.judul}</strong>
                    <p className="muted-sm">{log.pesan}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* 4. Daftar QR yang Sudah Dibuat */}
      <section className="card ws-card no-print" aria-labelledby="beranda-qr-title">
        <div className="table-toolbar">
          <div>
            <h2 id="beranda-qr-title">Daftar QR yang Sudah Dibuat ({filteredEtikets.length})</h2>
            <p className="muted-sm">
              Hanya menyimpan kode acak, obat, aturan pakai, bahasa, dan status verifikasi.
            </p>
          </div>

          <div className="qr-toolbar-controls">
            <div className="search-input-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Cari etiket QR"
                placeholder="Cari token, obat, aturan…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="segmented-inline" role="group" aria-label="Filter status QR">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'active', label: 'Aktif' },
                  { id: 'inactive', label: 'Nonaktif' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`seg-btn ${statusFilter === opt.id ? 'is-active' : ''}`}
                  aria-pressed={statusFilter === opt.id}
                  onClick={() => setStatusFilter(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button type="button" className="btn btn-outline btn-xs" onClick={onRefreshEtikets}>
              <RefreshCw size={13} aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {etiketsLoading ? (
          <p className="muted-sm" style={{ marginTop: '0.9rem' }}>
            Memuat daftar etiket QR…
          </p>
        ) : etiketsError ? (
          <div className="alert-danger" role="alert" style={{ marginTop: '0.9rem' }}>
            {etiketsError}
          </div>
        ) : etikets.length === 0 ? (
          <div className="chart-empty" style={{ marginTop: '0.9rem' }}>
            <p>Belum ada etiket QR yang diterbitkan untuk apotek Anda.</p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onNavigateView('etiket')}
            >
              Terbitkan QR Pertama
            </button>
          </div>
        ) : filteredEtikets.length === 0 ? (
          <p className="muted-sm" style={{ marginTop: '0.9rem' }}>
            Tidak ada etiket QR yang cocok dengan pencarian atau filter.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Obat</th>
                  <th>Aturan</th>
                  <th>Bahasa</th>
                  <th>Dibuat</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredEtikets.map((item) => {
                  const o = obatList.find((x) => x.id === item.obat_id);
                  const a = aturanList.find((x) => x.id === item.aturan_id);
                  return (
                    <tr key={item.token}>
                      <td className="mono">{item.token.slice(0, 10)}…</td>
                      <td>
                        <strong>{o ? `${o.nama} ${o.dosis}` : item.obat_id}</strong>
                      </td>
                      <td>{a ? `${a.id} · ${formatFrekuensi(a.frekuensi)}` : item.aturan_id}</td>
                      <td>{BAHASA_LABEL[item.bahasa]}</td>
                      <td className="nowrap muted-xs">{formatDateShort(item.created_at)}</td>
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

      {/* Modal Pratinjau & Cetak QR */}
      {previewEtiket && (
        <div
          className="qr-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-modal-title"
          onClick={() => setPreviewEtiket(null)}
        >
          <div className="qr-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="qr-modal-head no-print">
              <div>
                <h2 id="qr-modal-title">Pratinjau Stiker QR 50×30 mm</h2>
                <span className="muted-xs mono">#{previewEtiket.token.slice(0, 12)}</span>
              </div>
              <button
                type="button"
                className="notif-icon-btn"
                aria-label="Tutup pratinjau QR"
                onClick={() => setPreviewEtiket(null)}
              >
                <X size={20} />
              </button>
            </div>

            {previewObat && previewAturan ? (
              <div className="print-target">
                <LabelSticker
                  url={previewUrl}
                  obat={previewObat}
                  aturan={previewAturan}
                  bahasa={previewEtiket.bahasa}
                  token={previewEtiket.token}
                  showTicketCode={showTicketCodeOnSticker}
                />
              </div>
            ) : (
              <p className="muted-sm no-print">
                Detail obat atau aturan untuk etiket ini tidak lagi ditemukan di daftar aktif.
              </p>
            )}

            <div className="qr-url-box no-print">
              <span className="muted-xs">Tautan halaman pasien:</span>
              <code className="mono">{previewUrl}</code>
            </div>

            <div className="print-actions no-print">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.print()}
              >
                <Printer size={16} aria-hidden="true" />
                <span>Cetak Stiker</span>
              </button>
              <a className="btn btn-outline" href={`#/e/${previewEtiket.token}`}>
                Buka Halaman Pasien
              </a>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setPreviewEtiket(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
