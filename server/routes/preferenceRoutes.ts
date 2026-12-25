import { Router, type Request, type Response } from 'express';
import { isBahasaKode, isRecord } from '../config/env.ts';

export const preferenceRoutes = Router();

const CONSENT_COOKIE = 'suaraetiket_consent';
const PREF_LANG_COOKIE = 'suaraetiket_pref_lang';

function parseCookies(headerValue: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headerValue) return out;
  for (const part of headerValue.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) out[key] = val;
  }
  return out;
}

function buildCookieAttributes(req: Request, maxAgeSec: number): string {
  const forwardedProto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim();
  const isHttps = req.secure || forwardedProto === 'https';
  const sameSite = isHttps ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax';
  return `Path=/; Max-Age=${maxAgeSec}; ${sameSite}`;
}

preferenceRoutes.get('/', (req: Request, res: Response) => {
  const cookies = parseCookies(req.headers.cookie);
  res.json({
    consent: cookies[CONSENT_COOKIE] === 'accepted' || cookies[CONSENT_COOKIE] === 'essential'
      ? cookies[CONSENT_COOKIE]
      : null,
    prefLang: isBahasaKode(cookies[PREF_LANG_COOKIE]) ? cookies[PREF_LANG_COOKIE] : null,
  });
});

preferenceRoutes.post('/', (req: Request, res: Response) => {
  const body = isRecord(req.body) ? req.body : {};
  const setCookies: string[] = [];

  if (body.consent === 'accepted' || body.consent === 'essential') {
    setCookies.push(
      `${CONSENT_COOKIE}=${encodeURIComponent(body.consent)}; ${buildCookieAttributes(req, 60 * 60 * 24 * 180)}`
    );
  }

  if (body.prefLang !== undefined) {
    if (!isBahasaKode(body.prefLang)) {
      res.status(400).json({ error: 'Preferensi bahasa tidak valid.' });
      return;
    }
    setCookies.push(
      `${PREF_LANG_COOKIE}=${encodeURIComponent(body.prefLang)}; ${buildCookieAttributes(req, 60 * 60 * 24 * 30)}`
    );
  }

  if (setCookies.length > 0) {
    res.setHeader('Set-Cookie', setCookies);
  }

  res.json({ ok: true });
});
