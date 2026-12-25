import { useState } from 'react';
import { getCookieConsent, saveCookieConsent } from '../lib/clientStorage';

export function CookieBanner() {
  const [visible, setVisible] = useState<boolean>(() => getCookieConsent() === null);

  if (!visible) return null;

  async function handleChoose(choice: 'accepted' | 'essential') {
    await saveCookieConsent(choice);
    setVisible(false);
  }

  return (
    <aside className="cookie-banner no-print" role="region" aria-label="Pengaturan cookie">
      <div className="container cookie-inner">
        <p className="cookie-text">
          SuaraEtiket memakai cookie ringan untuk sesi masuk apoteker dan menyimpan preferensi
          bahasa kerja. Tidak ada data pribadi pasien yang disimpan di cookie.
        </p>
        <div className="cookie-actions">
          <button
            type="button"
            className="btn btn-outline btn-xs"
            onClick={() => handleChoose('essential')}
          >
            Esensial Saja
          </button>
          <button
            type="button"
            className="btn btn-primary btn-xs"
            onClick={() => handleChoose('accepted')}
          >
            Terima Semua
          </button>
        </div>
      </div>
    </aside>
  );
}
