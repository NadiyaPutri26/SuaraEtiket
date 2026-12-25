import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

type LangCode = 'id' | 'jv' | 'su' | 'mad';
type RuleCode = 'A1' | 'A2' | 'A3' | 'A4';

const apiKey = String(process.env.GEMINI_API_KEY ?? '').trim();
if (!apiKey) {
  console.error('ERROR: GEMINI_API_KEY tidak tersedia.');
  process.exit(1);
}

const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const STYLES: Record<LangCode, string> = {
  id: 'Read strictly verbatim in clear, standard Indonesian (Bahasa Indonesia baku) with warm, calm, slightly slow pronunciation like a friendly pharmacist explaining dosage instructions to a patient. Do not translate, add, or omit any words.',
  jv: 'Read strictly verbatim with an authentic native Javanese (Bahasa Jawa) accent and pronunciation: natural rounded Javanese vowels, clear articulation of "telu ping", "rong ping", "sepisan", "sakwise", and "sakdurunge". Warm, calm, slightly slow pace like a pharmacist speaking clearly to a patient. Do not translate, add, or omit any words.',
  su: 'Read strictly verbatim with an authentic native Sundanese (Bahasa Sunda Priangan) accent and pronunciation: genuine Sundanese "eu" vowel sound in words like "jeung", "peuting", and "sanggeus", and melodic Sundanese intonation. Warm, calm, slightly slow pace like a pharmacist speaking clearly to a patient. Do not translate, add, or omit any words.',
  mad: 'Read strictly verbatim with an authentic native Madurese (Bahasa Madura) accent and pronunciation: crisp Madurese cadence and geminate consonants in "tello", "settong", "saellana", "satengnga", and "sabellunna", and natural pronunciation of "E enom", "laggu", "ban malem", and "ngakan". Warm, calm, slightly slow pace like a pharmacist speaking clearly to a patient. Do not translate, add, or omit any words.',
};

const SCRIPTS: Record<LangCode, Record<RuleCode, string>> = {
  id: {
    A1: 'Diminum tiga kali sehari, satu tablet, sesudah makan.',
    A2: 'Diminum dua kali sehari, satu tablet, pagi dan malam sesudah makan.',
    A3: 'Diminum satu kali sehari, satu tablet, pagi sesudah makan.',
    A4: 'Diminum tiga kali sehari, satu tablet, setengah jam sebelum makan.',
  },
  jv: {
    A1: 'Diombe telu ping sedina, siji tablet, sakwise mangan.',
    A2: 'Diombe rong ping sedina, siji tablet, esuk lan bengi sakwise mangan.',
    A3: 'Diombe sepisan sedina, siji tablet, esuk sakwise mangan.',
    A4: 'Diombe telu ping sedina, siji tablet, setengah jam sakdurunge mangan.',
  },
  su: {
    A1: 'Diinum tilu kali sapoe, hiji tablet, sanggeus dahar.',
    A2: 'Diinum dua kali sapoe, hiji tablet, isuk jeung peuting sanggeus dahar.',
    A3: 'Diinum sakali sapoe, hiji tablet, isuk sanggeus dahar.',
    A4: 'Diinum tilu kali sapoe, hiji tablet, satengah jam samemeh dahar.',
  },
  mad: {
    A1: 'E enom tello kale saare, settong tablet, saellana ngakan.',
    A2: 'E enom dua kale saare, settong tablet, laggu ban malem saellana ngakan.',
    A3: 'E enom sakale saare, settong tablet, laggu saellana ngakan.',
    A4: 'E enom tello kale saare, settong tablet, satengnga jam sabellunna ngakan.',
  },
};

const OUT_DIR = path.resolve(process.cwd(), 'audio_src');
const ONLY_ARG = process.argv.slice(2); // opsional: jv/A1 mad/A4

function shouldGenerate(lang: LangCode, code: RuleCode): boolean {
  if (ONLY_ARG.length === 0) return true;
  return ONLY_ARG.includes(`${lang}/${code}`) || ONLY_ARG.includes(lang);
}

async function generateOne(lang: LangCode, code: RuleCode, text: string): Promise<void> {
  const dir = path.join(OUT_DIR, lang);
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, `${code}.wav`);

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style: STYLES[lang],
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: 'Kore' }],
    },
    store: false,
  });

  const audioOut = interaction.output_audio;
  if (!audioOut?.data) {
    throw new Error(`Audio kosong untuk ${lang}/${code}`);
  }

  const wavBuffer = Buffer.from(audioOut.data, 'base64');
  await fs.writeFile(target, wavBuffer);
  console.log(`[WAV OK] ${lang}/${code}.wav (${wavBuffer.length} B) <- "${text}"`);
}

async function main() {
  const langs: LangCode[] = ['id', 'jv', 'su', 'mad'];
  const codes: RuleCode[] = ['A1', 'A2', 'A3', 'A4'];

  for (const lang of langs) {
    for (const code of codes) {
      if (!shouldGenerate(lang, code)) continue;
      const existingPath = path.join(OUT_DIR, lang, `${code}.wav`);
      const existingStat = await fs.stat(existingPath).catch(() => null);
      if (existingStat && existingStat.size > 0 && ONLY_ARG.length === 0) {
        console.log(`[SKIP] ${lang}/${code}.wav sudah ada (${existingStat.size} B)`);
        continue;
      }

      let lastErr: unknown;
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        try {
          await generateOne(lang, code, SCRIPTS[lang][code]);
          lastErr = undefined;
          break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const waitSec = msg.includes('429') ? 25 : 4;
          console.warn(`[RETRY ${attempt}] ${lang}/${code} (tunggu ${waitSec}s):`, msg);
          await new Promise((r) => setTimeout(r, waitSec * 1000));
        }
      }
      if (lastErr) {
        throw lastErr;
      }
      // Jaga ritme agar aman di batas 3 req/menit jika dijalankan berurutan
      await new Promise((r) => setTimeout(r, 21000));
    }
  }
}

main().catch((err) => {
  console.error('GAGAL:', err);
  process.exit(1);
});
