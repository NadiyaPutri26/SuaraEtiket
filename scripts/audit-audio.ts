import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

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

const LANG_NAMES: Record<string, string> = {
  jv: 'Bahasa Jawa',
  su: 'Bahasa Sunda',
  mad: 'Bahasa Madura',
};

const EXPECTED: Record<string, Record<string, string>> = {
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

async function main() {
  for (const lang of ['jv', 'su', 'mad']) {
    for (const code of ['A1', 'A2', 'A3', 'A4']) {
      const mp3Path = path.resolve(process.cwd(), 'public', 'audio', lang, `${code}.mp3`);
      const buf = await fs.readFile(mp3Path);
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: buf.toString('base64'),
            mime_type: 'audio/mp3',
          },
          {
            type: 'text',
            text: `Transcribe strictly verbatim in ${LANG_NAMES[lang]} what is spoken in this audio. Do not translate. Output only the spoken transcript.`,
          },
        ],
        store: false,
      });
      const heard = (interaction.output_text ?? '').trim();
      console.log(`[${lang}/${code}]`);
      console.log(`  TARGET: ${EXPECTED[lang][code]}`);
      console.log(`  DENGAR: ${heard}`);
    }
  }
}

main().catch((err) => {
  console.error('AUDIT GAGAL:', err);
  process.exit(1);
});
