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
}

/**
 * Stiker QR thermal 50×30 mm. Hanya menyandikan URL token acak tanpa PII pasien.
 * Menjadi satu-satunya elemen yang tampil saat @media print aktif.
 */
export function LabelSticker({
  url,
  obat,
  aturan,
  bahasa,
  token,
  showTicketCode = true,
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

  return (
    <div className="sticker-preview-wrap">
      <div
        className="thermal-sticker"
        role="img"
        aria-label={`Stiker QR ${obat.nama} ${obat.dosis}, ${aturan.frekuensi} ${makanRingkas}, ${BAHASA_LABEL[bahasa]}`}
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
