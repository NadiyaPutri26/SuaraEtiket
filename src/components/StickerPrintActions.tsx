import { useEffect, useState } from 'react';
import { Download, Printer, Unplug } from 'lucide-react';
import {
  connectBluetoothPrinter,
  disconnectBluetoothPrinter,
  downloadStickerPng,
  getConnectedPrinterName,
  isWebBluetoothSupported,
  printStickerViaBluetooth,
  subscribePrinterDisconnect,
  type StickerRenderOptions,
} from '../lib/thermalPrinter';

interface StickerPrintActionsProps {
  sticker: StickerRenderOptions;
  patientHref?: string;
  compact?: boolean;
  onStatus?: (tone: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

type PrinterState = 'idle' | 'connecting' | 'printing';

export function StickerPrintActions({
  sticker,
  patientHref,
  compact = false,
  onStatus,
}: StickerPrintActionsProps) {
  const [printerName, setPrinterName] = useState<string | null>(() => getConnectedPrinterName());
  const [printerState, setPrinterState] = useState<PrinterState>('idle');
  const [inlineMsg, setInlineMsg] = useState<{ tone: 'ok' | 'err' | 'info'; text: string } | null>(
    null
  );
  const btSupported = isWebBluetoothSupported();

  useEffect(() => {
    return subscribePrinterDisconnect(() => {
      setPrinterName(null);
      setInlineMsg({
        tone: 'info',
        text: 'Koneksi printer terputus. Tekan Cetak QR untuk menyambung ulang.',
      });
    });
  }, []);

  async function handlePrintQr() {
    setInlineMsg(null);
    const alreadyConnected = Boolean(getConnectedPrinterName());
    setPrinterState(alreadyConnected ? 'printing' : 'connecting');

    try {
      if (!alreadyConnected) {
        const name = await connectBluetoothPrinter();
        setPrinterName(name);
        setPrinterState('printing');
      }
      const printedOn = await printStickerViaBluetooth(sticker);
      setPrinterName(printedOn);
      const text = `Stiker berhasil dikirim ke ${printedOn}.`;
      setInlineMsg({ tone: 'ok', text });
      onStatus?.('success', 'Cetak QR berhasil', text);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mencetak lewat Bluetooth. Silakan gunakan tombol Unduh PNG.';
      const isCancelled = msg.toLowerCase().includes('dibatalkan');
      setInlineMsg({ tone: isCancelled ? 'info' : 'err', text: msg });
      if (!isCancelled) {
        onStatus?.('error', 'Cetak QR gagal', msg);
      }
    } finally {
      setPrinterState('idle');
    }
  }

  function handleDisconnect() {
    disconnectBluetoothPrinter();
    setPrinterName(null);
    setInlineMsg({ tone: 'info', text: 'Printer Bluetooth diputuskan.' });
  }

  async function handleDownloadPng() {
    setInlineMsg(null);
    try {
      const fileName = await downloadStickerPng(sticker);
      const text = `Gambar stiker disimpan (${fileName}).`;
      setInlineMsg({ tone: 'ok', text });
      onStatus?.('success', 'PNG diunduh', fileName);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat file PNG stiker.';
      setInlineMsg({ tone: 'err', text: msg });
      onStatus?.('error', 'Gagal mengunduh PNG', msg);
    }
  }

  const busy = printerState !== 'idle';

  return (
    <div className={`printer-actions-panel no-print ${compact ? 'is-compact' : ''}`}>
      <div className="print-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handlePrintQr}
          disabled={busy}
        >
          <Printer size={16} aria-hidden="true" />
          <span>
            {printerState === 'connecting'
              ? 'Menghubungkan…'
              : printerState === 'printing'
                ? 'Mencetak…'
                : 'Cetak QR'}
          </span>
        </button>

        <button
          type="button"
          className="btn btn-outline"
          onClick={handleDownloadPng}
          disabled={busy}
        >
          <Download size={16} aria-hidden="true" />
          <span>Unduh PNG</span>
        </button>

        {patientHref && (
          <a className="btn btn-outline" href={patientHref}>
            Buka Halaman Pasien
          </a>
        )}
      </div>

      {printerName && (
        <div className="printer-conn-row">
          <span className="status-ok">Terhubung: {printerName}</span>
          <button type="button" className="btn-link-inline" onClick={handleDisconnect}>
            <Unplug size={13} aria-hidden="true" />
            <span>Putuskan</span>
          </button>
        </div>
      )}

      {inlineMsg && (
        <div
          className={
            inlineMsg.tone === 'ok'
              ? 'alert-ok'
              : inlineMsg.tone === 'err'
                ? 'alert-danger'
                : 'alert-status'
          }
          role={inlineMsg.tone === 'err' ? 'alert' : 'status'}
        >
          {inlineMsg.text}
        </div>
      )}

      <p className="field-hint">
        {btSupported
          ? 'Tekan Cetak QR untuk mencetak langsung ke printer thermal Bluetooth aktif, atau Unduh PNG untuk cetak 50×30 mm lewat aplikasi printer.'
          : 'Browser ini belum mendukung Web Bluetooth. Gunakan Chrome di Android/Desktop untuk Cetak QR, atau tekan Unduh PNG untuk cetak lewat aplikasi printer.'}
      </p>
    </div>
  );
}
