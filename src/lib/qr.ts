import QRCode from 'qrcode';

export async function generateQrDataUrl(text: string, width = 480): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111817',
      light: '#FFFFFF',
    },
  });
}
