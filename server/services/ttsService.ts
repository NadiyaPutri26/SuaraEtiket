import { audioAi, LANGUAGE_META, type BahasaKode } from '../config/env.ts';
import { encodeWavToMp3 } from './mp3Encoder.ts';

export interface TtsMp3Output {
  bahasa: BahasaKode;
  mimeType: 'audio/mpeg';
  base64: string;
  sizeBytes: number;
  sampleRate: number;
}

export async function generateRegionalAudioMp3(
  bahasa: BahasaKode,
  text: string
): Promise<TtsMp3Output> {
  const langInfo = LANGUAGE_META[bahasa];
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style: `Baca dengan pelafalan ${langInfo.name} (${langInfo.register}) yang sangat jelas, hangat, tenang, sedikit pelan, seperti apoteker yang menjelaskan aturan minum obat kepada pasien.`,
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
    throw new Error(`Server suara tidak mengembalikan audio untuk ${langInfo.name}.`);
  }

  const wavBuffer = Buffer.from(audioOut.data, 'base64');
  const { mp3, sampleRate } = encodeWavToMp3(wavBuffer, 64);

  return {
    bahasa,
    mimeType: 'audio/mpeg',
    base64: mp3.toString('base64'),
    sizeBytes: mp3.length,
    sampleRate,
  };
}
