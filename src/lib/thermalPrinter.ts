import QRCode from 'qrcode';
import { BAHASA_LABEL, type AturanPakai, type BahasaKode, type Obat } from '../types';

export interface StickerRenderOptions {
  url: string;
  obat: Obat;
  aturan: AturanPakai;
  bahasa: BahasaKode;
  token: string;
  showTicketCode?: boolean;
  namaPanggilan?: string | null;
}

export const STICKER_WIDTH_PX = 400;
export const STICKER_HEIGHT_PX = 240;

const KNOWN_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000fff0-0000-1000-8000-00805f9b34fb',
  '0000180a-0000-1000-8000-00805f9b34fb',
];

interface MinimalBluetoothCharacteristic {
  properties: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValue: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
}

interface MinimalBluetoothService {
  getCharacteristics: () => Promise<MinimalBluetoothCharacteristic[]>;
}

interface MinimalBluetoothServer {
  connected: boolean;
  connect: () => Promise<MinimalBluetoothServer>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<MinimalBluetoothService[]>;
}

interface MinimalBluetoothDevice {
  name?: string;
  gatt?: MinimalBluetoothServer;
  addEventListener: (type: string, listener: () => void) => void;
}

interface MinimalWebBluetooth {
  requestDevice: (options: {
    acceptAllDevices?: boolean;
    optionalServices?: string[];
  }) => Promise<MinimalBluetoothDevice>;
}

function getWebBluetooth(): MinimalWebBluetooth | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { bluetooth?: MinimalWebBluetooth };
  return nav.bluetooth ?? null;
}

export function isWebBluetoothSupported(): boolean {
  return Boolean(getWebBluetooth());
}

export function isFileShareSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
}

let cachedDevice: MinimalBluetoothDevice | null = null;
let cachedCharacteristic: MinimalBluetoothCharacteristic | null = null;
const disconnectListeners = new Set<() => void>();

export function getConnectedPrinterName(): string | null {
  if (cachedDevice?.gatt?.connected && cachedCharacteristic) {
    return cachedDevice.name?.trim() || 'Printer Thermal BLE';
  }
  return null;
}

export function subscribePrinterDisconnect(listener: () => void): () => void {
  disconnectListeners.add(listener);
  return () => {
    disconnectListeners.delete(listener);
  };
}

export function disconnectBluetoothPrinter(): void {
  try {
    if (cachedDevice?.gatt?.connected) {
      cachedDevice.gatt.disconnect();
    }
  } catch {
  }
  cachedDevice = null;
  cachedCharacteristic = null;
}

function handleDeviceDisconnected() {
  cachedCharacteristic = null;
  disconnectListeners.forEach((fn) => fn());
}

async function resolveWritableCharacteristic(
  server: MinimalBluetoothServer
): Promise<MinimalBluetoothCharacteristic> {
  const services = await server.getPrimaryServices();
  for (const service of services) {
    try {
      const chars = await service.getCharacteristics();
      const writableNoResp = chars.find((c) => c.properties.writeWithoutResponse);
      if (writableNoResp) return writableNoResp;
      const writable = chars.find((c) => c.properties.write);
      if (writable) return writable;
    } catch {
    }
  }
  throw new Error(
    'Perangkat Bluetooth terhubung, tetapi tidak ditemukan jalur cetak BLE ESC/POS. Kemungkinan printer memakai Bluetooth Classic (SPP) — silakan gunakan tombol "Unduh PNG 50×30 mm" untuk mencetak lewat aplikasi bawaan printer.'
  );
}

export async function connectBluetoothPrinter(): Promise<string> {
  const bt = getWebBluetooth();
  if (!bt) {
    throw new Error(
      'Browser ini belum mendukung koneksi Web Bluetooth (biasanya pada iOS Safari atau Firefox). Gunakan Chrome di Android/Desktop, atau tekan "Unduh PNG 50×30 mm".'
    );
  }

  let device: MinimalBluetoothDevice;
  try {
    device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: KNOWN_PRINTER_SERVICES,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('cancel')) {
      throw new Error('Pemilihan perangkat Bluetooth dibatalkan.');
    }
    throw new Error(
      'Gagal membuka pemindai Bluetooth. Pastikan Bluetooth HP/laptop aktif dan izin perangkat diaktifkan.'
    );
  }

  if (!device.gatt) {
    throw new Error('Perangkat ini tidak mendukung koneksi Bluetooth Low Energy (BLE).');
  }

  try {
    const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
    const char = await resolveWritableCharacteristic(server);
    cachedDevice = device;
    cachedCharacteristic = char;
    device.addEventListener('gattserverdisconnected', handleDeviceDisconnected);
    return device.name?.trim() || 'Printer Thermal BLE';
  } catch (err) {
    disconnectBluetoothPrinter();
    if (err instanceof Error) throw err;
    throw new Error(
      'Tidak dapat tersambung ke printer Bluetooth. Pastikan printer menyala dan tidak sedang dipakai perangkat lain.'
    );
  }
}

function getMakanRingkas(waktu: AturanPakai['waktu_makan']): string {
  if (waktu === 'sesudah') return 'Sesudah makan';
  if (waktu === 'sebelum') return 'Sebelum makan';
  return 'Saat makan';
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        current = rest;
        break;
      }
      current = words[i];
    }
  }
  lines.push(current);

  const lastIdx = lines.length - 1;
  while (lines[lastIdx].length > 3 && ctx.measureText(lines[lastIdx]).width > maxWidth) {
    lines[lastIdx] = `${lines[lastIdx].slice(0, -2)}…`;
  }
  return lines.slice(0, maxLines);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar QR untuk stiker.'));
    img.src = src;
  });
}

export async function renderStickerCanvas(
  options: StickerRenderOptions
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = STICKER_WIDTH_PX;
  canvas.height = STICKER_HEIGHT_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Kanvas gambar tidak tersedia pada browser ini.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, STICKER_WIDTH_PX, STICKER_HEIGHT_PX);

  const qrDataUrl = await QRCode.toDataURL(options.url, {
    width: 384,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
  const qrImg = await loadImage(qrDataUrl);
  const qrSize = 196;
  const qrX = 12;
  const qrY = Math.round((STICKER_HEIGHT_PX - qrSize) / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  ctx.fillStyle = '#000000';
  ctx.fillRect(216, 20, 1, STICKER_HEIGHT_PX - 40);

  const textX = 228;
  const maxW = STICKER_WIDTH_PX - textX - 10;
  let cursorY = 38;

  const nickname = String(options.namaPanggilan ?? '').trim();
  if (nickname) {
    ctx.fillStyle = '#000000';
    ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
    const nickLines = wrapCanvasText(ctx, `Untuk: ${nickname}`, maxW, 1);
    for (const line of nickLines) {
      ctx.fillText(line, textX, cursorY);
      cursorY += 20;
    }
    cursorY += 4;
  } else {
    cursorY = 54;
  }

  ctx.fillStyle = '#000000';
  ctx.font = '800 19px "Plus Jakarta Sans", Arial, sans-serif';
  const drugLines = wrapCanvasText(ctx, `${options.obat.nama} ${options.obat.dosis}`, maxW, 2);
  for (const line of drugLines) {
    ctx.fillText(line, textX, cursorY);
    cursorY += 23;
  }

  cursorY += 8;

  const makanRingkas = getMakanRingkas(options.aturan.waktu_makan);
  ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
  const ruleLines = wrapCanvasText(
    ctx,
    `${options.aturan.frekuensi} · ${makanRingkas}`,
    maxW,
    2
  );
  for (const line of ruleLines) {
    ctx.fillText(line, textX, cursorY);
    cursorY += 21;
  }

  const showCode = options.showTicketCode !== false;
  const metaText = `${BAHASA_LABEL[options.bahasa].replace('Bahasa ', '')}${
    showCode ? ` · #${options.token.slice(0, 8)}` : ''
  }`;
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  const metaLines = wrapCanvasText(ctx, metaText, maxW, 1);
  if (metaLines[0]) {
    ctx.fillText(metaLines[0], textX, STICKER_HEIGHT_PX - 26);
  }

  return canvas;
}

function buildStickerFileName(options: StickerRenderOptions): string {
  const safeDrug = options.obat.nama
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return `stiker-qr-${safeDrug || 'obat'}-${options.token.slice(0, 8)}.png`;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Gagal membuat file gambar PNG stiker.'));
      },
      'image/png',
      1
    );
  });
}

export async function downloadStickerPng(options: StickerRenderOptions): Promise<string> {
  const canvas = await renderStickerCanvas(options);
  const blob = await canvasToPngBlob(canvas);
  const fileName = buildStickerFileName(options);
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  return fileName;
}

export async function shareStickerPng(options: StickerRenderOptions): Promise<boolean> {
  if (!isFileShareSupported()) return false;
  const canvas = await renderStickerCanvas(options);
  const blob = await canvasToPngBlob(canvas);
  const fileName = buildStickerFileName(options);
  const file = new File([blob], fileName, { type: 'image/png' });
  if (!navigator.canShare({ files: [file] })) return false;
  await navigator.share({
    title: `Stiker QR ${options.obat.nama}`,
    text: `Stiker QR 50×30 mm untuk ${options.obat.nama} ${options.obat.dosis}`,
    files: [file],
  });
  return true;
}

function encodeCanvasToEscPos(canvas: HTMLCanvasElement): Uint8Array {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak tersedia.');

  const width = canvas.width;
  const height = canvas.height;
  const bytesPerRow = Math.ceil(width / 8);
  const imageData = ctx.getImageData(0, 0, width, height).data;

  const raster = new Uint8Array(bytesPerRow * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const r = imageData[idx];
      const g = imageData[idx + 1];
      const b = imageData[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 165) {
        const byteIdx = y * bytesPerRow + (x >> 3);
        raster[byteIdx] |= 0x80 >> (x & 7);
      }
    }
  }

  const initCmd = [0x1b, 0x40, 0x1b, 0x61, 0x01];
  const xL = bytesPerRow & 0xff;
  const xH = (bytesPerRow >> 8) & 0xff;
  const yL = height & 0xff;
  const yH = (height >> 8) & 0xff;
  const headerCmd = [0x1d, 0x76, 0x30, 0x00, xL, xH, yL, yH];
  const feedCmd = [0x1b, 0x64, 0x03];

  const out = new Uint8Array(initCmd.length + headerCmd.length + raster.length + feedCmd.length);
  let offset = 0;
  out.set(initCmd, offset);
  offset += initCmd.length;
  out.set(headerCmd, offset);
  offset += headerCmd.length;
  out.set(raster, offset);
  offset += raster.length;
  out.set(feedCmd, offset);
  return out;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function printStickerViaBluetooth(options: StickerRenderOptions): Promise<string> {
  if (!cachedDevice?.gatt?.connected || !cachedCharacteristic) {
    await connectBluetoothPrinter();
  }

  const char = cachedCharacteristic;
  if (!char) {
    throw new Error('Koneksi printer Bluetooth terputus. Silakan hubungkan kembali.');
  }

  const canvas = await renderStickerCanvas(options);
  const payload = encodeCanvasToEscPos(canvas);

  let chunkSize = 100;
  for (let i = 0; i < payload.length; i += chunkSize) {
    const slice = payload.slice(i, i + chunkSize);
    try {
      if (char.properties.writeWithoutResponse && char.writeValueWithoutResponse) {
        await char.writeValueWithoutResponse(slice);
      } else {
        await char.writeValue(slice);
      }
    } catch {
      if (chunkSize > 20) {
        chunkSize = 20;
        i -= 100;
        continue;
      }
      throw new Error(
        'Pengiriman data ke printer terputus di tengah jalan. Coba ulangi atau gunakan "Unduh PNG 50×30 mm".'
      );
    }
    await sleep(14);
  }

  return cachedDevice?.name?.trim() || 'Printer Thermal BLE';
}
