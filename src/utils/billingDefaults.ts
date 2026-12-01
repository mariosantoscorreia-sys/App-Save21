import { DEFAULT_PRICING_CATALOG } from '../data/defaults';
import {
  BillingCategory,
  BillingLineItem,
  BillingSheet,
  PricingCatalog,
  WorkOrder,
} from '../types';
import { parseDurationToDecimalHours } from './formatters';

export const BILLING_UNITS: Array<{ value: BillingLineItem['unit']; label: string }> = [
  { value: 'h', label: 'h (Horas)' },
  { value: 'km', label: 'km' },
  { value: 'un', label: 'un (Unidade)' },
  { value: 'kg', label: 'kg' },
  { value: 'serv', label: 'serv (Serviço)' },
];

export const VAT_RATES = [23, 13, 6, 0];

export const PAYMENT_TERMS_OPTIONS = [
  'Pronto Pagamento',
  'Transferência Bancária (30 Dias)',
  'Transferência Bancária (60 Dias)',
  'Garantia / Débito Técnico',
  'Contrato de Manutenção',
];

export function inferBillingCategory(line: BillingLineItem): BillingCategory {
  if (line.category) return line.category;
  const desc = line.description.toLowerCase();
  if (line.unit === 'km' || desc.includes('desloca')) {
    return 'Deslocação de Viatura Técnica';
  }
  if (
    line.unit === 'h' ||
    desc.includes('mão de obra') ||
    desc.includes('mao de obra') ||
    desc.includes('diagnóstico') ||
    desc.includes('técnico')
  ) {
    return 'Mão de Obra Técnica AVAC';
  }
  return 'Peças e Materiais de Reparação';
}

export function buildBillingLinesFromOrder(
  order: WorkOrder,
  catalog: PricingCatalog = DEFAULT_PRICING_CATALOG
): BillingLineItem[] {
  const report = order.report;
  const lines: BillingLineItem[] = [];
  const nowSeed = Date.now();

  const workLabel = report?.workCategory || order.serviceType;
  const hours = report
    ? parseDurationToDecimalHours(
        report.actionDurationHours,
        report.arrivalTime,
        report.departureTime
      )
    : 1;

  // 1. Mão de Obra Técnica AVAC
  lines.push({
    id: `bill-${nowSeed}-labor`,
    category: 'Mão de Obra Técnica AVAC',
    description: `Mão de Obra Técnica AVAC — ${workLabel} (${order.equipment.brand} ${order.equipment.type})`,
    reference: order.orderNumber,
    unit: 'h',
    quantity: hours,
    unitPrice: catalog.laborHourlyRate ?? 45,
    discountPct: 0,
    vatRate: 23,
  });

  // 2. Deslocação de Viatura Técnica
  const hasKm = Boolean(report && typeof report.distanceKm === 'number' && report.distanceKm > 0);
  lines.push({
    id: `bill-${nowSeed}-travel`,
    category: 'Deslocação de Viatura Técnica',
    description: 'Deslocação de Viatura Técnica ao Local da Obra',
    reference: hasKm ? 'DESL-KM' : 'DESL-SERV',
    unit: hasKm ? 'km' : 'serv',
    quantity: hasKm ? (report?.distanceKm ?? 1) : 1,
    unitPrice: hasKm ? (catalog.travelPerKmRate ?? 0.5) : (catalog.travelFixedRate ?? 35),
    discountPct: 0,
    vatRate: 23,
  });

  // 3. Peças e Materiais de Reparação (Fluido, Peças e Spares)
  if (report?.fluorinatedGas?.applicable) {
    const chargedKg = parseFloat(String(report.fluorinatedGas.chargedKg || '0').replace(',', '.'));
    if (!Number.isNaN(chargedKg) && chargedKg > 0) {
      const gasPrice = catalog.gasRatesPerKg?.[report.fluorinatedGas.gasType] ?? 65;
      lines.push({
        id: `bill-${nowSeed}-gas`,
        category: 'Peças e Materiais de Reparação',
        description: `Fluido Frigorígeno ${report.fluorinatedGas.gasType} (Fornecimento e Carga)`,
        reference: report.fluorinatedGas.gasType,
        unit: 'kg',
        quantity: chargedKg,
        unitPrice: gasPrice,
        discountPct: 0,
        vatRate: 23,
      });
    }
  }

  const catalogParts = catalog.commonParts ?? [];
  const findCatalogUnitPrice = (desc: string, ref?: string): number => {
    const d = desc.trim().toLowerCase();
    const r = (ref ?? '').trim().toLowerCase();
    const match = catalogParts.find(
      (cp) =>
        (r && cp.reference.trim().toLowerCase() === r) ||
        (d && cp.description.trim().toLowerCase() === d)
    );
    return match?.unitPrice ?? 0;
  };

  const existingNames = new Set<string>();
  const makePartKey = (desc: string, ref?: string) =>
    `${desc.trim().toLowerCase()}||${(ref ?? '').trim().toLowerCase()}`;

  if (report?.parts?.length) {
    report.parts.forEach((part, idx) => {
      existingNames.add(part.description.trim().toLowerCase());
      existingNames.add(makePartKey(part.description, part.manufacturerRef));
      lines.push({
        id: `bill-${nowSeed}-part-${idx}`,
        category: 'Peças e Materiais de Reparação',
        description: part.description,
        reference: part.manufacturerRef || undefined,
        unit: 'un',
        quantity: part.quantity || 1,
        unitPrice: findCatalogUnitPrice(part.description, part.manufacturerRef),
        discountPct: 0,
        vatRate: 23,
      });
    });
  }

  const billableRequestedParts = (order.requestedParts ?? []).filter((reqPart) => {
    if (
      reqPart.status === 'Para Devolver ao Dept. Peças' ||
      reqPart.status === 'Devolvida ao Dept. Peças'
    ) {
      return false;
    }
    if (reqPart.status === 'Aplicada na OT') return true;
    return order.status === 'Concluído' || report?.outcome === 'Concluída';
  });

  billableRequestedParts.forEach((reqPart, idx) => {
    const desc = (reqPart.description || reqPart.manufacturerRef || '').trim();
    if (!desc) return;
    const key = makePartKey(desc, reqPart.manufacturerRef);
    if (existingNames.has(key) || existingNames.has(desc.toLowerCase())) return;
    existingNames.add(key);
    existingNames.add(desc.toLowerCase());
    lines.push({
      id: `bill-${nowSeed}-reqpart-${idx}`,
      category: 'Peças e Materiais de Reparação',
      description: reqPart.requisitionNumber
        ? `${desc} (Req. ${reqPart.requisitionNumber})`
        : desc,
      reference: reqPart.manufacturerRef || reqPart.requisitionNumber || undefined,
      unit: 'un',
      quantity: reqPart.quantity || 1,
      unitPrice: findCatalogUnitPrice(desc, reqPart.manufacturerRef),
      discountPct: 0,
      vatRate: 23,
    });
  });

  const existingDescriptions: string[] = [];
  if (report?.parts?.length) {
    report.parts.forEach((p) => {
      if (p.description.trim()) existingDescriptions.push(p.description.trim().toLowerCase());
    });
  }
  billableRequestedParts.forEach((p) => {
    const d = (p.description || p.manufacturerRef || '').trim().toLowerCase();
    if (d) existingDescriptions.push(d);
  });

  const isAlreadyCovered = (spare: string, label: string): boolean => {
    const s = spare.toLowerCase();
    const l = label.toLowerCase();
    return (
      existingNames.has(s) ||
      existingNames.has(l) ||
      existingDescriptions.some((d) => d.includes(s) || s.includes(d))
    );
  };

  const indoorSpares = report?.sparesIndoor ?? [];
  indoorSpares.forEach((spare, idx) => {
    const label = `${spare} — Unidade Interior`;
    if (!isAlreadyCovered(spare, label)) {
      lines.push({
        id: `bill-${nowSeed}-spin-${idx}`,
        category: 'Peças e Materiais de Reparação',
        description: label,
        reference: 'SPARE-UI',
        unit: 'un',
        quantity: 1,
        unitPrice: 0,
        discountPct: 0,
        vatRate: 23,
      });
    }
  });

  const outdoorSpares = report?.sparesOutdoor ?? [];
  outdoorSpares.forEach((spare, idx) => {
    const label = `${spare} — Unidade Exterior`;
    if (!isAlreadyCovered(spare, label)) {
      lines.push({
        id: `bill-${nowSeed}-spout-${idx}`,
        category: 'Peças e Materiais de Reparação',
        description: label,
        reference: 'SPARE-UE',
        unit: 'un',
        quantity: 1,
        unitPrice: 0,
        discountPct: 0,
        vatRate: 23,
      });
    }
  });

  return lines;
}

export function createInitialBillingFromOrder(
  order: WorkOrder,
  nextBillingNumber: string,
  catalog: PricingCatalog = DEFAULT_PRICING_CATALOG
): BillingSheet {
  const isWarrantyEligible =
    order.serviceType === 'Em Garantia' &&
    order.report?.warrantyValidation !== 'Não Elegível';

  return {
    billingNumber: nextBillingNumber,
    issueDate: new Date().toISOString().split('T')[0],
    status: 'Rascunho',
    billToName: order.customer.name,
    billToNif: '',
    billToAddress: order.customer.address,
    billToPostalCode: order.customer.postalCode,
    billToCity: order.customer.city,
    billToEmail: order.customer.email,
    purchaseOrderRef: order.processRef,
    paymentTerms: isWarrantyEligible
      ? 'Garantia / Débito Técnico'
      : 'Transferência Bancária (30 Dias)',
    notes: order.report?.technicalNotes
      ? `Intervenção realizada em ${order.report.actionDate || order.scheduledDate}. ${
          order.report.warrantyValidation === 'Não Elegível'
            ? `Garantia Não Elegível: ${order.report.warrantyJustification}`
            : ''
        }`.trim()
      : '',
    lines: buildBillingLinesFromOrder(order, catalog),
    updatedAt: new Date().toISOString(),
  };
}
