export function formatINR(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  if (Number.isInteger(num)) {
    return `₹${num}`;
  }
  return `₹${num.toFixed(2)}`;
}

export function formatOrderCode(orderNumber: number): string {
  return `CC-${orderNumber}`;
}

export function calculateDeliveryFee(totalQuantity: number): number {
  const qty = Math.floor(Number(totalQuantity) || 0);
  if (qty <= 0) return 0;
  if (qty <= 2) return 15;
  if (qty === 3) return qty * 10;
  return qty * 6;
}

export function getDeliveryFeeNote(totalQuantity: number): string {
  const qty = Math.floor(Number(totalQuantity) || 0);
  if (qty <= 0) return '';
  if (qty <= 2) return 'flat (1 to 2 items)';
  if (qty === 3) return '₹10 / item (3 items)';
  return '₹6 / item (4+ items)';
}

export function normalizeIndianPhone(input: string): string {
  const digits = input.replace(/\D+/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianPhone(input: string): boolean {
  const normalized = normalizeIndianPhone(input);
  return /^[6-9][0-9]{9}$/.test(normalized);
}

export function calculateZeroxEstimate(
  copies: number,
  pages: number,
  printType: 'bw' | 'color',
  bwRate: number,
  colorRate: number,
): { copies: number; pages: number; rate: number; total: number } {
  const safeCopies = Math.max(1, Math.min(500, Math.floor(Number(copies) || 1)));
  const safePages = Math.max(1, Math.min(2000, Math.floor(Number(pages) || 1)));
  const rate = printType === 'color' ? colorRate : bwRate;
  const total = safeCopies * safePages * rate;
  return {
    copies: safeCopies,
    pages: safePages,
    rate,
    total,
  };
}

export function buildZeroxWhatsAppUrl(
  whatsappNumber: string,
  copies: number,
  pages: number,
  printType: 'bw' | 'color',
  estimateTotal: number,
): { url: string; configured: boolean; message: string } {
  const cleanNumber = whatsappNumber.replace(/\D+/g, '');
  const configured =
    cleanNumber.length >= 10 && !whatsappNumber.toUpperCase().includes('X');
  const label = printType === 'color' ? 'colour' : 'black and white';
  const message = `Print order: ${copies} ${copies === 1 ? 'copy' : 'copies'}, ${pages} ${pages === 1 ? 'page' : 'pages'} each, ${label}, estimate ${formatINR(estimateTotal)}. I will attach the file here.`;
  const url = `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
  return { url, configured, message };
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Protect spreadsheets against CSV formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isSameLocalDay(iso: string, ref: Date = new Date()): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}
