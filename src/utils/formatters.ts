import { BillingLineItem, CustomerInfo } from '../types';

export function formatDatePt(isoDate?: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function calculateDurationHHMM(arrival?: string, departure?: string): string {
  if (!arrival || !departure) return '';
  const [ah, am] = arrival.split(':').map(Number);
  const [dh, dm] = departure.split(':').map(Number);
  if ([ah, am, dh, dm].some((n) => Number.isNaN(n))) return '';
  const diff = dh * 60 + dm - (ah * 60 + am);
  if (diff < 0) return '';
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  return `${hours}.${String(mins).padStart(2, '0')}`;
}

export function formatDurationLabel(arrival?: string, departure?: string): string {
  if (!arrival || !departure) return 'Calculado após hora de saída';
  const [ah, am] = arrival.split(':').map(Number);
  const [dh, dm] = departure.split(':').map(Number);
  if ([ah, am, dh, dm].some((n) => Number.isNaN(n))) return '';
  const diff = dh * 60 + dm - (ah * 60 + am);
  if (diff < 0) return 'Hora de saída anterior à chegada';
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  return `${hours}h ${String(mins).padStart(2, '0')}min`;
}

export function buildGoogleMapsUrl(customer: CustomerInfo): string {
  const query = [customer.address, customer.postalCode, customer.city, 'Portugal']
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildWazeUrl(customer: CustomerInfo): string {
  const query = [customer.address, customer.postalCode, customer.city, 'Portugal']
    .filter(Boolean)
    .join(', ');
  return `https://waze.com/ul?q=${encodeURIComponent(query)}&navigate=yes`;
}

function normalizePtPhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.length === 9 && /^(9|2|3)/.test(digits)) return `351${digits}`;
  return digits;
}

export function buildCustomerOnWayMessage(
  orderNumber: string,
  customerName: string,
  technicianName?: string
): string {
  const techPart = technicianName ? `O técnico ${technicianName} da Save21` : 'A equipa técnica da Save21';
  const contactGreeting = customerName ? `Olá ${customerName},` : 'Olá,';
  return `${contactGreeting} ${techPart} está a caminho para a intervenção ${orderNumber}. Obrigado.`;
}

export function buildCustomerWhatsAppUrl(phone: string, message: string): string {
  const digits = normalizePtPhoneDigits(phone);
  return digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildCustomerSmsUrl(phone: string, message: string): string {
  const cleaned = phone.replace(/\s+/g, '');
  return `sms:${cleaned}?body=${encodeURIComponent(message)}`;
}

export function cleanTelHref(phone: string): string {
  return `tel:${phone.replace(/\s+/g, '')}`;
}

/**
 * Comprime imagem capturada no telemóvel para Data URL leve (máx 960px, JPEG 0.72)
 * evitando exceder a quota do localStorage.
 */
export async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler ficheiro de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagem inválido.'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

const eurFormatter = new Intl.NumberFormat('pt-PT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrencyEur(value: number): string {
  return eurFormatter.format(Number.isFinite(value) ? value : 0);
}

export function parseDurationToDecimalHours(
  durationStr?: string,
  arrival?: string,
  departure?: string
): number {
  const auto = calculateDurationHHMM(arrival, departure) || durationStr || '';
  if (!auto) return 1;
  const cleaned = auto.replace(':', '.').replace(',', '.').trim();
  const [hStr, mStr] = cleaned.split('.');
  const hours = parseInt(hStr, 10);
  const mins = mStr ? parseInt(mStr.padEnd(2, '0').slice(0, 2), 10) : 0;
  if (Number.isNaN(hours)) return 1;
  const total = hours + (Number.isNaN(mins) ? 0 : mins) / 60;
  return Math.max(0.25, Math.round(total * 100) / 100);
}

export interface VatBreakdownRow {
  rate: number;
  base: number;
  vat: number;
}

export interface BillingTotals {
  grossSubtotal: number;
  totalDiscount: number;
  netSubtotal: number;
  totalVat: number;
  grandTotal: number;
  vatBreakdown: VatBreakdownRow[];
}

export interface BillingLineAmounts {
  gross: number;
  discount: number;
  net: number;
  vat: number;
  total: number;
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(value) + 1e-9) * 100)) / 100;
}

export function computeBillingLineAmounts(line: BillingLineItem): BillingLineAmounts {
  const qty = Number.isFinite(line.quantity) ? Math.max(0, line.quantity) : 0;
  const price = Number.isFinite(line.unitPrice) ? Math.max(0, line.unitPrice) : 0;
  const discPct = Number.isFinite(line.discountPct)
    ? Math.min(100, Math.max(0, line.discountPct))
    : 0;
  const vatRate = Number.isFinite(line.vatRate) ? Math.max(0, line.vatRate) : 0;

  const gross = roundCurrency(qty * price);
  const discount = roundCurrency(gross * (discPct / 100));
  const net = roundCurrency(gross - discount);
  const vat = roundCurrency(net * (vatRate / 100));

  return {
    gross,
    discount,
    net,
    vat,
    total: roundCurrency(net + vat),
  };
}

export function computeBillingTotals(lines: BillingLineItem[]): BillingTotals {
  let grossSubtotal = 0;
  let totalDiscount = 0;
  let netSubtotal = 0;
  const vatBaseMap = new Map<number, number>();

  for (const line of lines) {
    const vatRate = Number.isFinite(line.vatRate) ? Math.max(0, line.vatRate) : 0;
    const amounts = computeBillingLineAmounts(line);

    grossSubtotal = roundCurrency(grossSubtotal + amounts.gross);
    totalDiscount = roundCurrency(totalDiscount + amounts.discount);
    netSubtotal = roundCurrency(netSubtotal + amounts.net);

    const currentBase = vatBaseMap.get(vatRate) ?? 0;
    vatBaseMap.set(vatRate, roundCurrency(currentBase + amounts.net));
  }

  const vatBreakdown: VatBreakdownRow[] = Array.from(vatBaseMap.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([rate, base]) => {
      const roundedBase = roundCurrency(base);
      return {
        rate,
        base: roundedBase,
        vat: roundCurrency(roundedBase * (rate / 100)),
      };
    });

  const totalVat = vatBreakdown.reduce((sum, row) => roundCurrency(sum + row.vat), 0);

  return {
    grossSubtotal,
    totalDiscount,
    netSubtotal,
    totalVat,
    grandTotal: roundCurrency(netSubtotal + totalVat),
    vatBreakdown,
  };
}

