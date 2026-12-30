import { useEffect, useState } from 'react';
import { generateQrDataUrl } from '../lib/qr';
import { BAHASA_LABEL, type AturanPakai, type BahasaKode, type Obat } from '../types';

interface LabelStickerProps {
  url: string;
  obat: Obat;
  aturan: AturanPakai;
  bahasa: BahasaKode;
  token: string;
  showTicketCode?: boolean;
  namaPanggilan?: string | null;
}

export function LabelSticker({
  url,
  obat,
  aturan,
  bahasa,
  token,
  showTicketCode = true,
  namaPanggilan,
}: LabelStickerProps) {
  const [qrSrc, setQrSrc] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    generateQrDataUrl(url, 480)
      .then((dataUrl) => {
        if (!cancelled) setQrSrc(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrSrc('');
      });

    return () => {
      cancelled = true;
    };
  }, [url]);

  const makanRingkas =
    aturan.waktu_makan === 'sesudah'
      ? 'Sesudah makan'
      : aturan.waktu_makan === 'sebelum'
        ? 'Sebelum makan'
        : 'Saat makan';

  const cleanNick = String(namaPanggilan ?? '').trim();

  return (
    <div className="sticker-preview-wrap">
      <div
        className="thermal-sticker"
        role="img"
        aria-label={`Stiker QR ${cleanNick ? `untuk ${cleanNick}, ` : ''}${obat.nama} ${obat.dosis}, ${aturan.frekuensi} ${makanRingkas}, ${BAHASA_LABEL[bahasa]}`}
      >
        <div className="thermal-qr">
          {qrSrc ? (
            <img
              src={qrSrc}
              alt={`Kode QR petunjuk obat ${obat.nama} ${obat.dosis}`}
              className="thermal-qr-img"
            />
          ) : (
            <div className="thermal-qr-placeholder" aria-hidden="true">
              QR
            </div>
          )}
        </div>
        <div className="thermal-text">
          {cleanNick && <span className="thermal-nick">Untuk: {cleanNick}</span>}
          <strong className="thermal-drug">
            {obat.nama} {obat.dosis}
          </strong>
          <strong className="thermal-rule">
            {aturan.frekuensi} · {makanRingkas}
          </strong>
          <span className="thermal-meta">
            {BAHASA_LABEL[bahasa]}
            {showTicketCode ? ` · #${token.slice(0, 8)}` : ''}
          </span>
        </div>
      </div>
    </div>
  );
}
