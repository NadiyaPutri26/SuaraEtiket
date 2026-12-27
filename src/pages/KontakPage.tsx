import { useEffect, useState, type FormEvent } from 'react';
import { Mail, MessageCircle, Instagram, Clock, Send, CheckCircle2 } from 'lucide-react';
import type { NotifikasiKategori, LaporanUser } from '../types';
import { createLaporan } from '../lib/laporanService';

interface KontakPageProps {
  defaultName?: string;
  defaultInstansi?: string;
  defaultEmail?: string;
  onNotify?: (input: {
    kategori: NotifikasiKategori;
    judul: string;
    pesan: string;
    tone: 'success' | 'error' | 'info';
  }) => void;
}

const DEV_CONTACT = {
  teamName: 'Tim Pengembang SuaraEtiket',
  email: 'admin@suaraetiket.id',
  whatsappLabel: '62123456789',
  whatsappNumber: '62123456789', 
  instagramLabel: '@suaraetiket',
  instagramUrl: 'https://instagram.com/suaraetiket', 
  hours: 'Senin–Jumat, 08.00–16.00 WIB',
};

const KONTAK_DRAFT_KEY = 'suaraetiket_draft_kontak';

interface KontakDraft {
  name: string;
  instansi: string;
  replyContact: string;
  topic: string;
  message: string;
}

function readKontakDraft(): KontakDraft | null {
  try {
    const raw = sessionStorage.getItem(KONTAK_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as KontakDraft;
  } catch {
    return null;
  }
}

export function KontakPage({
  defaultName = '',
  defaultInstansi = '',
  defaultEmail = '',
  onNotify,
}: KontakPageProps) {
  const initialDraft = readKontakDraft();
  const [name, setName] = useState(initialDraft?.name ?? defaultName);
  const [instansi, setInstansi] = useState(initialDraft?.instansi ?? defaultInstansi);
  const [replyContact, setReplyContact] = useState(initialDraft?.replyContact ?? defaultEmail);
  const [topic, setTopic] = useState(initialDraft?.topic ?? 'Kendala audio atau cetak QR');
  const [message, setMessage] = useState(initialDraft?.message ?? '');
  const [errorMsg, setErrorMsg] = useState('');
  const [mailtoUrl, setMailtoUrl] = useState('');
  const [waUrl, setWaUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedReport, setSubmittedReport] = useState<LaporanUser | null>(null);

  useEffect(() => {
    try {
      if (message.trim() || name !== defaultName || instansi !== defaultInstansi || replyContact !== defaultEmail) {
        const draft: KontakDraft = { name, instansi, replyContact, topic, message };
        sessionStorage.setItem(KONTAK_DRAFT_KEY, JSON.stringify(draft));
      } else {
        sessionStorage.removeItem(KONTAK_DRAFT_KEY);
      }
    } catch {
      // ignore
    }
  }, [name, instansi, replyContact, topic, message, defaultName, defaultInstansi, defaultEmail]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setMailtoUrl('');
    setWaUrl('');

    const cleanName = name.trim();
    const cleanReply = replyContact.trim();
    const cleanMessage = message.trim();

    if (!cleanName || !cleanReply || !cleanMessage) {
      setErrorMsg('Mohon lengkapi nama, kontak balasan, dan isi pesan.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createLaporan({
        nama_pengirim: cleanName,
        nama_instansi: instansi.trim(),
        kontak: cleanReply,
        topik: topic,
        pesan: cleanMessage,
      });

      setSubmittedReport(created);
      setMessage('');
      try {
        sessionStorage.removeItem(KONTAK_DRAFT_KEY);
      } catch {
        // ignore
      }

      const fullBody = [
        `ID Laporan: ${created.id}`,
        `Nama: ${cleanName}`,
        instansi.trim() ? `Apotek / Instansi: ${instansi.trim()}` : '',
        `Kontak Balasan: ${cleanReply}`,
        `Topik: ${topic}`,
        '',
        'Pesan:',
        cleanMessage,
      ]
        .filter(Boolean)
        .join('\n');

      const subject = encodeURIComponent(`[SuaraEtiket ${created.id}] ${topic} — ${cleanName}`);
      setMailtoUrl(`mailto:${DEV_CONTACT.email}?subject=${subject}&body=${encodeURIComponent(fullBody)}`);

      if (DEV_CONTACT.whatsappNumber) {
        setWaUrl(
          `https://wa.me/${DEV_CONTACT.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(fullBody)}`
        );
      }

      onNotify?.({
        kategori: 'sistem',
        judul: 'Laporan Terkirim ke Admin',
        pesan: `Laporan Anda telah berhasil dikirim ke Administrator Sistem (${created.id}).`,
        tone: 'success',
      });
    } catch {
      setErrorMsg('Gagal mengirim laporan ke sistem. Silakan coba kembali.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="contact-dev-grid">
      <section className="card ws-card" aria-labelledby="kontak-dev-info-title">
        <h2 id="kontak-dev-info-title">Saluran Resmi Tim Pengembang</h2>
        <p className="muted-sm">
          Hubungi tim jika menemui kendala pemutaran audio, membutuhkan masukan terjemahan bahasa
          daerah, atau ingin menyampaikan saran pengembangan.
        </p>

        <dl className="dev-channel-list">
          <div className="dev-channel-row">
            <dt>
              <Mail size={17} aria-hidden="true" />
              <span>Email</span>
            </dt>
            <dd>
              <a className="text-link" href={`mailto:${DEV_CONTACT.email}`}>
                {DEV_CONTACT.email}
              </a>
            </dd>
          </div>

          <div className="dev-channel-row">
            <dt>
              <MessageCircle size={17} aria-hidden="true" />
              <span>WhatsApp</span>
            </dt>
            <dd>
              {DEV_CONTACT.whatsappNumber ? (
                <a
                  className="text-link"
                  href={`https://wa.me/${DEV_CONTACT.whatsappNumber.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {DEV_CONTACT.whatsappLabel}
                </a>
              ) : (
                <span className="muted-sm">{DEV_CONTACT.whatsappLabel}</span>
              )}
            </dd>
          </div>

          <div className="dev-channel-row">
            <dt>
              <Instagram size={17} aria-hidden="true" />
              <span>Instagram</span>
            </dt>
            <dd>
              {DEV_CONTACT.instagramUrl ? (
                <a
                  className="text-link"
                  href={DEV_CONTACT.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {DEV_CONTACT.instagramLabel}
                </a>
              ) : (
                <span className="muted-sm">{DEV_CONTACT.instagramLabel}</span>
              )}
            </dd>
          </div>

          <div className="dev-channel-row">
            <dt>
              <Clock size={17} aria-hidden="true" />
              <span>Jam layanan</span>
            </dt>
            <dd>{DEV_CONTACT.hours}</dd>
          </div>
        </dl>
      </section>

      <section className="card ws-card" aria-labelledby="kontak-dev-form-title">
        <h2 id="kontak-dev-form-title">Kirim Pesan atau Laporan ke Admin</h2>
        <p className="muted-sm">
          Laporan kendala, saran, atau pertanyaan Anda akan langsung terkirim ke portal Administrator Sistem untuk ditindaklanjuti.
        </p>

        <form className="stack-md" onSubmit={handleSubmit} noValidate>
          {submittedReport && (
            <div className="alert-ok" role="status" style={{ padding: '0.85rem 1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: 'var(--ok-ink)' }}>
                <CheckCircle2 size={18} />
                <span>Laporan Berhasil Terkirim ke Admin!</span>
              </div>
              <p className="muted-xs" style={{ marginTop: '0.35rem', color: 'var(--ink)' }}>
                ID Laporan: <strong>{submittedReport.id}</strong> · Topik: {submittedReport.topik}
              </p>
              <p className="muted-xs" style={{ marginTop: '0.2rem', color: 'var(--ink-muted)' }}>
                Laporan Anda kini tercatat di antrean administrator dan dapat segera dijadwalkan perbaikan / maintenance.
              </p>
            </div>
          )}

          <div className="form-pair">
            <div className="field">
              <label htmlFor="dev-name">Nama Pengirim</label>
              <input
                id="dev-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama Anda"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="dev-instansi">Apotek / Instansi</label>
              <input
                id="dev-instansi"
                type="text"
                value={instansi}
                onChange={(e) => setInstansi(e.target.value)}
                placeholder="Asal apotek Anda"
              />
            </div>
          </div>

          <div className="form-pair">
            <div className="field">
              <label htmlFor="dev-reply">Email / No. WhatsApp Balasan</label>
              <input
                id="dev-reply"
                type="text"
                value={replyContact}
                onChange={(e) => setReplyContact(e.target.value)}
                placeholder="nama@apotek.id / 0812..."
                required
              />
            </div>

            <div className="field">
              <label htmlFor="dev-topic">Topik</label>
              <select id="dev-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
                <option value="Kendala audio atau cetak QR">Kendala audio atau cetak QR</option>
                <option value="Saran bahasa daerah">Saran bahasa daerah</option>
                <option value="Masukan fitur baru">Masukan fitur baru</option>
                <option value="Kerja sama & pertanyaan umum">Kerja sama &amp; pertanyaan umum</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="dev-msg">Pesan / Rincian Kendala</label>
            <textarea
              id="dev-msg"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ceritakan kendala atau saran Anda secara rinci…"
              required
            />
          </div>

          {errorMsg && (
            <div className="alert-danger" role="alert">
              {errorMsg}
            </div>
          )}

          <div className="save-actions" style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={15} aria-hidden="true" />
              <span>{submitting ? 'Mengirim ke Admin…' : 'Kirim Laporan ke Admin'}</span>
            </button>

            {(mailtoUrl || waUrl) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="muted-xs">Kirim tembusan:</span>
                {mailtoUrl && (
                  <a className="btn btn-outline btn-xs" href={mailtoUrl}>
                    Email
                  </a>
                )}
                {waUrl && (
                  <a
                    className="btn btn-outline btn-xs"
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp
                  </a>
                )}
              </div>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
