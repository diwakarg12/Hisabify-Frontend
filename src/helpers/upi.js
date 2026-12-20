/**
 * Parses standard UPI QR Code URI strings into structured objects
 * Format: upi://pay?pa=address@upi&pn=Name&am=100.00&tn=Note&cu=INR
 */
// Moved from ScanAndPayModal.jsx (#14).
export const parseUpiQr = (qrString) => {
  if (!qrString) return null;
  const trimmed = qrString.trim();

  if (trimmed.toLowerCase().startsWith('upi://pay')) {
    try {
      const url = new URL(trimmed.replace(/^upi:\/\//i, 'http://'));
      const params = new URLSearchParams(url.search);
      return {
        pa: params.get('pa') || '',
        pn: params.get('pn') ? decodeURIComponent(params.get('pn')) : '',
        am: params.get('am') || '',
        tn: params.get('tn') ? decodeURIComponent(params.get('tn')) : '',
        cu: params.get('cu') || 'INR',
        raw: trimmed,
      };
    } catch {
      // Fallback manual regex match
      const paMatch = trimmed.match(/pa=([^&]+)/i);
      const pnMatch = trimmed.match(/pn=([^&]+)/i);
      const amMatch = trimmed.match(/am=([^&]+)/i);
      const tnMatch = trimmed.match(/tn=([^&]+)/i);
      return {
        pa: paMatch ? decodeURIComponent(paMatch[1]) : '',
        pn: pnMatch ? decodeURIComponent(pnMatch[1]) : '',
        am: amMatch ? decodeURIComponent(amMatch[1]) : '',
        tn: tnMatch ? decodeURIComponent(tnMatch[1]) : '',
        cu: 'INR',
        raw: trimmed,
      };
    }
  }

  // Simple VPA / UPI ID format (e.g. 9876543210@paytm)
  if (/^[a-zA-Z0-9.\-_]+@[a-zA-Z0-9]+$/.test(trimmed)) {
    return {
      pa: trimmed,
      pn: trimmed.split('@')[0],
      am: '',
      tn: '',
      cu: 'INR',
      raw: `upi://pay?pa=${trimmed}&cu=INR`,
    };
  }

  return null;
};
