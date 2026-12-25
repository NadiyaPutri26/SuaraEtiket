import { Router, type Request, type Response } from 'express';
import {
  cleanText,
  GEMINI_API_KEY,
  isBahasaKode,
  isRecord,
  LANGUAGE_META,
  mapGeminiError,
} from '../config/env.ts';
import { requirePharmacist } from '../middleware/auth.ts';
import { translateCatalogToRegional } from '../services/translationService.ts';
import { generateRegionalAudioMp3 } from '../services/ttsService.ts';

export const catalogRoutes = Router();

catalogRoutes.post('/translate', requirePharmacist, async (req: Request, res: Response) => {
  if (!GEMINI_API_KEY) {
    res.status(500).json({
      error: 'Kunci GEMINI_API_KEY belum terpasang di server. Atur di panel Settings > Secrets.',
    });
    return;
  }

  const body = isRecord(req.body) ? req.body : {};
  const kind = body.kind === 'obat' ? 'obat' : body.kind === 'aturan' ? 'aturan' : '';

  if (!kind) {
    res.status(400).json({ error: 'Jenis katalog tidak valid (harus obat atau aturan).' });
    return;
  }

  try {
    if (kind === 'obat') {
      const nama = cleanText(body.nama, 120);
      const dosis = cleanText(body.dosis, 60);
      const bentuk = cleanText(body.bentuk, 60);
      const pelafalan = cleanText(body.pelafalan, 240);

      if (!nama || !dosis || !bentuk) {
        res.status(400).json({ error: 'Nama obat, dosis, dan bentuk sediaan wajib diisi.' });
        return;
      }

      const result = await translateCatalogToRegional({ kind: 'obat', nama, dosis, bentuk, pelafalan });
      res.json(result);
      return;
    }

    const teks_id = cleanText(body.teks_id, 360);
    const frekuensi = cleanText(body.frekuensi, 40);
    const waktu_makan = cleanText(body.waktu_makan, 20);
    const catatan = cleanText(body.catatan, 160);

    if (!teks_id) {
      res.status(400).json({ error: 'Kalimat aturan pakai Bahasa Indonesia wajib diisi.' });
      return;
    }

    const result = await translateCatalogToRegional({
      kind: 'aturan',
      teks_id,
      frekuensi,
      waktu_makan,
      catatan,
    });
    res.json(result);
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

catalogRoutes.post('/generate-audio', requirePharmacist, async (req: Request, res: Response) => {
  if (!GEMINI_API_KEY) {
    res.status(500).json({
      error: 'Kunci GEMINI_API_KEY belum terpasang di server. Atur di panel Settings > Secrets.',
    });
    return;
  }

  const body = isRecord(req.body) ? req.body : {};
  const bahasa = body.bahasa;
  const text = cleanText(body.text, 420);

  if (!isBahasaKode(bahasa)) {
    res.status(400).json({ error: 'Kode bahasa tidak valid (gunakan id, jv, su, atau mad).' });
    return;
  }

  if (!text) {
    res.status(400).json({
      error: `Teks ${LANGUAGE_META[bahasa].name} wajib diisi sebelum membuat audio.`,
    });
    return;
  }

  try {
    const result = await generateRegionalAudioMp3(bahasa, text);
    res.json(result);
  } catch (err) {
    const mapped = mapGeminiError(err);
    if (mapped.status === 429) {
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        fallbackBrowserVoice: true,
        error:
          'Kuota harian pembuatan file MP3 otomatis sedang habis. Anda dapat langsung memakai Suara Browser (gratis) atau mengunggah file .mp3 sendiri.',
      });
      return;
    }
    res.status(mapped.status).json({ error: mapped.message });
  }
});
