import { isBahasaKode, type AppSettings, type BahasaKode } from '../types';

export type CookieConsentValue = 'accepted' | 'essential';

const CONSENT_COOKIE = 'suaraetiket_consent';
const PREF_LANG_COOKIE = 'suaraetiket_pref_lang';

const LS_CATALOG_FILTER = 'suaraetiket_ui_catalog_filter';
const LS_DRAFT_OBAT = 'suaraetiket_ui_draft_obat';
const LS_SETTINGS = 'suaraetiket_ui_settings';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultBahasa: 'jv',
  textSize: 'normal',
  toastsEnabled: true,
  showTicketCodeOnSticker: true,
};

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

export function saveCookieConsent(consent: CookieConsentValue): void {
  setCookie(CONSENT_COOKIE, consent, 180);
}

export function getPreferredLanguageCookie(): BahasaKode | null {
  const val = getCookie(PREF_LANG_COOKIE);
  return isBahasaKode(val) ? val : null;
}

export function savePreferredLanguageCookie(bahasa: BahasaKode): void {
  if (getCookieConsent() === 'essential') return;
  setCookie(PREF_LANG_COOKIE, bahasa, 30);
}

export function readAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS);
    if (!raw) {
      const cookieLang = getPreferredLanguageCookie();
      return {
        ...DEFAULT_APP_SETTINGS,
        defaultBahasa: cookieLang ?? DEFAULT_APP_SETTINGS.defaultBahasa,
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      defaultBahasa: isBahasaKode(parsed.defaultBahasa)
        ? parsed.defaultBahasa
        : getPreferredLanguageCookie() ?? 'jv',
      textSize: parsed.textSize === 'large' ? 'large' : 'normal',
      toastsEnabled: parsed.toastsEnabled !== false,
      showTicketCodeOnSticker: parsed.showTicketCodeOnSticker !== false,
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function writeAppSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
    savePreferredLanguageCookie(settings.defaultBahasa);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.textSize = settings.textSize;
    }
  } catch {
    // Abaikan jika penyimpanan browser dibatasi
  }
}

export function applyTextSizePreference(textSize: 'normal' | 'large'): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.textSize = textSize;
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
  } catch {
    // Abaikan
  }
}

const LS_SIDEBAR_COLLAPSED = 'suaraetiket_ui_sidebar_collapsed';

export function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(LS_SIDEBAR_COLLAPSED) === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(LS_SIDEBAR_COLLAPSED, collapsed ? '1' : '0');
  } catch {
    // Abaikan
  }
}

export interface LoginSessionRecord {
  id: string;
  email: string;
  timestamp: string;
  device: string;
}

const LS_LOGIN_SESSIONS = 'suaraetiket_login_sessions';

export function recordLoginSession(email: string): void {
  try {
    const raw = localStorage.getItem(LS_LOGIN_SESSIONS);
    const list: LoginSessionRecord[] = raw ? JSON.parse(raw) : [];
    const now = Date.now();
    if (list.length > 0 && list[0].email === email && now - new Date(list[0].timestamp).getTime() < 30000) {
      return;
    }
    const record: LoginSessionRecord = {
      id: Math.random().toString(36).slice(2, 9),
      email,
      timestamp: new Date().toISOString(),
      device: typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent) ? 'Perangkat Seluler' : 'Komputer Desktop',
    };
    const next = [record, ...list].slice(0, 15);
    localStorage.setItem(LS_LOGIN_SESSIONS, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function readLoginSessions(): LoginSessionRecord[] {
  try {
    const raw = localStorage.getItem(LS_LOGIN_SESSIONS);
    if (!raw) return [];
    return JSON.parse(raw) as LoginSessionRecord[];
  } catch {
    return [];
  }
}
