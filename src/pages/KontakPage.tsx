import { useState, type FormEvent } from 'react';
import { Mail, MessageCircle, Instagram, Clock, Send } from 'lucide-react';
import type { NotifikasiKategori } from '../types';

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

/**
 * Sesuaikan data kontak tim pengembang di bawah ini dengan nomor/akun resmi Anda.
 */
const DEV_CONTACT = {
  teamName: 'Tim Pengembang SuaraEtiket',
  email: 'kontak@suaraetiket.id',
  whatsappLabel: 'Belum diisi',
  whatsappNumber: '62123456789', 
  instagramLabel: '@suaraetiket (sesuaikan akun resmi)',
  instagramUrl: 'https://instagram.com/suaraetiket', 
  hours: 'Senin–Jumat, 08.00–16.00 WIB',
};

export function KontakPage({
  defaultName = '',
  defaultInstansi = '',
  defaultEmail = '',
  onNotify,
}: KontakPageProps) {
  const [name, setName] = useState(defaultName);
  const [instansi, setInstansi] = useState(defaultInstansi);
  const [replyContact, setReplyContact] = useState(defaultEmail);
  const [topic, setTopic] = useState('Kendala audio atau cetak QR');
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [mailtoUrl, setMailtoUrl] = useState('');
  const [waUrl, setWaUrl] = useState('');

  function handleSubmit(e: FormEvent) {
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

    const fullBody = [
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

    const subject = encodeURIComponent(`[SuaraEtiket] ${topic} — ${cleanName}`);
    setMailtoUrl(`mailto:${DEV_CONTACT.email}?subject=${subject}&body=${encodeURIComponent(fullBody)}`);

    if (DEV_CONTACT.whatsappNumber) {
      setWaUrl(
        `https://wa.me/${DEV_CONTACT.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(fullBody)}`
      );
    }

    onNotify?.({
      kategori: 'sistem',
      judul: 'Pesan siap dikirim',
      pesan: 'Pilih aplikasi email atau WhatsApp untuk meneruskan pesan ke tim pengembang.',
      tone: 'success',
    });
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
        <h2 id="kontak-dev-form-title">Kirim Pesan atau Laporan</h2>
        <p className="muted-sm">
          Pesan akan disiapkan untuk dikirim melalui aplikasi email atau WhatsApp perangkat Anda.
        </p>

        <form className="stack-md" onSubmit={handleSubmit} noValidate>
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
            <label htmlFor="dev-msg">Pesan</label>
            <textarea
              id="dev-msg"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ceritakan kendala atau saran Anda dengan singkat…"
              required
            />
          </div>

          {errorMsg && (
            <div className="alert-danger" role="alert">
              {errorMsg}
            </div>
          )}

          {(mailtoUrl || waUrl) && (
            <div className="alert-ok" role="status">
              <p>Pesan siap dikirim ke {DEV_CONTACT.teamName}.</p>
              <div className="save-actions" style={{ marginTop: '0.5rem' }}>
                {mailtoUrl && (
                  <a className="btn btn-primary btn-xs" href={mailtoUrl}>
                    Buka Email
                  </a>
                )}
                {waUrl && (
                  <a
                    className="btn btn-outline btn-xs"
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Buka WhatsApp
                  </a>
                )}
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary">
            <Send size={15} aria-hidden="true" />
            <span>Siapkan Pesan</span>
          </button>
        </form>
      </section>
    </div>
  );
}
