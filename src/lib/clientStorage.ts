import { isBahasaKode, type BahasaKode } from '../types';

export type CookieConsentValue = 'accepted' | 'essential';

const CONSENT_COOKIE = 'suaraetiket_consent';
const PREF_LANG_COOKIE = 'suaraetiket_pref_lang';

// Hanya state UI non-sensitif yang disimpan di localStorage (bukan kredensial atau data pasien)
const LS_ACTIVE_TAB = 'suaraetiket_ui_tab';
const LS_CATALOG_FILTER = 'suaraetiket_ui_catalog_filter';
const LS_DRAFT_OBAT = 'suaraetiket_ui_draft_obat';

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`).exec(document.cookie);
  return match ? decodeURIComponent(match[1]) : null;
}

function setCookie(name: string, value: string, maxAgeDays: number): void {
  if (typeof document === 'undefined') return;
  const maxAge = maxAgeDays * 24 * 60 * 60;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function getCookieConsent(): CookieConsentValue | null {
  const val = getCookie(CONSENT_COOKIE);
  if (val === 'accepted' || val === 'essential') return val;
  return null;
}

export async function saveCookieConsent(consent: CookieConsentValue): Promise<void> {
  setCookie(CONSENT_COOKIE, consent, 180);
  try {
    await fetch('/api/preferences/cookie', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consent }),
    });
  } catch {
    // Tetap gunakan cookie browser bila server sementara tidak terjangkau
  }
}

export function getPreferredLanguageCookie(): BahasaKode | null {
  const val = getCookie(PREF_LANG_COOKIE);
  return isBahasaKode(val) ? val : null;
}

export async function savePreferredLanguageCookie(bahasa: BahasaKode): Promise<void> {
  if (getCookieConsent() === 'essential') return;
  setCookie(PREF_LANG_COOKIE, bahasa, 30);
  try {
    await fetch('/api/preferences/cookie', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefLang: bahasa }),
    });
  } catch {
    // Abaikan gangguan jaringan sementara untuk preferensi ringan
  }
}

export function readStoredTab(): 'etiket' | 'katalog' {
  try {
    const raw = localStorage.getItem(LS_ACTIVE_TAB);
    return raw === 'katalog' ? 'katalog' : 'etiket';
  } catch {
    return 'etiket';
  }
}

export function writeStoredTab(tab: 'etiket' | 'katalog'): void {
  try {
    localStorage.setItem(LS_ACTIVE_TAB, tab);
  } catch {
    // Abaikan jika browser membatasi penyimpanan lokal
  }
}

export function readCatalogFilter(): string {
  try {
    return localStorage.getItem(LS_CATALOG_FILTER) ?? '';
  } catch {
    return '';
  }
}

export function writeCatalogFilter(query: string): void {
  try {
    localStorage.setItem(LS_CATALOG_FILTER, query);
  } catch {
    // Abaikan
  }
}

export interface ObatDraft {
  id: string;
  nama: string;
  dosis: string;
  bentuk: string;
}

export function readObatDraft(): ObatDraft | null {
  try {
    const raw = localStorage.getItem(LS_DRAFT_OBAT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ObatDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      id: String(parsed.id ?? ''),
      nama: String(parsed.nama ?? ''),
      dosis: String(parsed.dosis ?? ''),
      bentuk: String(parsed.bentuk ?? 'Tablet'),
    };
  } catch {
    return null;
  }
}

export function writeObatDraft(draft: ObatDraft): void {
  try {
    localStorage.setItem(LS_DRAFT_OBAT, JSON.stringify(draft));
  } catch {
    // Abaikan
  }
}

export function clearNonEssentialUiStorage(): void {
  try {
    localStorage.removeItem(LS_DRAFT_OBAT);
    localStorage.removeItem(LS_CATALOG_FILTER);
    localStorage.removeItem(LS_ACTIVE_TAB);
  } catch {
    // Abaikan
  }
}
