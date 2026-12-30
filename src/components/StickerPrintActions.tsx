import { useEffect, useState } from 'react';
import { Bluetooth, Download, Printer, Share2, Unplug } from 'lucide-react';
import {
  connectBluetoothPrinter,
  disconnectBluetoothPrinter,
  downloadStickerPng,
  getConnectedPrinterName,
  isFileShareSupported,
  isWebBluetoothSupported,
  printStickerViaBluetooth,
  shareStickerPng,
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
  const shareSupported = isFileShareSupported();

  useEffect(() => {
    return subscribePrinterDisconnect(() => {
      setPrinterName(null);
      setInlineMsg({
        tone: 'info',
        text: 'Koneksi printer Bluetooth terputus. Tekan Cetak Bluetooth untuk menyambung ulang.',
      });
    });
  }, []);

  async function handleBluetoothPrint() {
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
      onStatus?.('success', 'Cetak Bluetooth berhasil', text);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mencetak lewat Bluetooth. Coba gunakan Unduh PNG 50×30 mm.';
      setInlineMsg({ tone: 'err', text: msg });
      onStatus?.('error', 'Cetak Bluetooth gagal', msg);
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
      const text = `Gambar stiker disimpan (${fileName}). Buka di aplikasi printer thermal Anda untuk cetak 50×30 mm.`;
      setInlineMsg({ tone: 'ok', text });
      onStatus?.('success', 'PNG 50×30 mm diunduh', fileName);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat file PNG stiker.';
      setInlineMsg({ tone: 'err', text: msg });
      onStatus?.('error', 'Gagal mengunduh PNG', msg);
    }
  }

  async function handleSharePng() {
    setInlineMsg(null);
    try {
      const shared = await shareStickerPng(sticker);
      if (!shared) {
        await handleDownloadPng();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('abort') || msg.toLowerCase().includes('cancel')) return;
      await handleDownloadPng();
    }
  }

  const busy = printerState !== 'idle';

  return (
    <div className={`printer-actions-panel no-print ${compact ? 'is-compact' : ''}`}>
      <div className="print-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleBluetoothPrint}
          disabled={busy}
        >
          <Bluetooth size={16} aria-hidden="true" />
          <span>
            {printerState === 'connecting'
              ? 'Menghubungkan…'
              : printerState === 'printing'
                ? 'Mencetak…'
                : 'Cetak Bluetooth'}
          </span>
        </button>

        <button
          type="button"
          className="btn btn-outline"
          onClick={handleDownloadPng}
          disabled={busy}
        >
          <Download size={16} aria-hidden="true" />
          <span>Unduh PNG 50×30 mm</span>
        </button>

        {shareSupported && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleSharePng}
            disabled={busy}
          >
            <Share2 size={16} aria-hidden="true" />
            <span>Bagikan ke App Printer</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn-outline"
          onClick={() => window.print()}
          disabled={busy}
        >
          <Printer size={16} aria-hidden="true" />
          <span>Cetak Browser</span>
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
          ? 'Dialog cetak bawaan Android hanya mendeteksi printer Wi-Fi. Untuk printer thermal Bluetooth, tekan Cetak Bluetooth (khusus printer BLE di Chrome) atau Unduh PNG 50×30 mm lalu cetak lewat aplikasi printer Anda.'
          : 'Browser ini tidak mendukung Web Bluetooth langsung. Gunakan Chrome di Android/Desktop, atau tekan Unduh PNG 50×30 mm untuk mencetak lewat aplikasi printer thermal Bluetooth Anda.'}
      </p>
    </div>
  );
}
