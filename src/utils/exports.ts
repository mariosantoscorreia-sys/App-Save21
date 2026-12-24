import { Technician, WorkOrder } from '../types';
import { computeBillingTotals, formatDatePt } from './formatters';
import { formatOrderTechniciansLabel } from './technicians';
import { getOrderDistrict } from './scheduling';

function csvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export function downloadWorkOrdersCsv(orders: WorkOrder[], technicians: Technician[]): void {
  const headers = [
    'Nº OT',
    'Ref. Processo',
    'Estado',
    'Prioridade',
    'Tipo de Serviço',
    'Data Agendada',
    'Período',
    'Técnico(s)',
    'Cliente',
    'Telemóvel',
    'Email',
    'Morada',
    'Código Postal',
    'Localidade',
    'Zona (Distrito)',
    'Marca',
    'Tipo Equipamento',
    'Mod. Interior',
    'Mod. Exterior',
    'Nº Série',
    'Avaria Reportada',
  ];

  const rows = orders.map((order) =>
    [
      order.orderNumber,
      order.processRef,
      order.status,
      order.priority,
      order.serviceType,
      order.scheduledDate ? formatDatePt(order.scheduledDate) : 'Por agendar',
      order.scheduledDate ? order.scheduledPeriod : '—',
      order.scheduledDate ? formatOrderTechniciansLabel(order, technicians) : 'Por atribuir',
      order.customer.name,
      order.customer.phone,
      order.customer.email,
      order.customer.address,
      order.customer.postalCode,
      order.customer.city,
      getOrderDistrict(order),
      order.equipment.brand,
      order.equipment.type,
      order.equipment.indoorModel,
      order.equipment.outdoorModel,
      order.equipment.serialNumber,
      order.reportedFault,
    ]
      .map(csvCell)
      .join(';')
  );

  const csvContent = '\uFEFF' + [headers.map(csvCell).join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `save21-ordens-trabalho-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadBillingCsv(orders: WorkOrder[], technicians: Technician[]): void {
  const billedOrders = orders.filter((o) => Boolean(o.billing));
  const headers = [
    'Nº Faturação',
    'Data Emissão',
    'Estado Faturação',
    'Nº Ordem Trabalho',
    'Ref. Processo',
    'Data Ação',
    'Técnico',
    'Cliente',
    'NIF',
    'Equipamento',
    'Condições Pagamento',
    'Subtotal (€)',
    'IVA (€)',
    'Total c/ IVA (€)',
  ];

  const rows = billedOrders.map((order) => {
    const billing = order.billing!;
    const totals = computeBillingTotals(billing.lines);
    return [
      billing.billingNumber,
      formatDatePt(billing.issueDate),
      billing.status,
      order.orderNumber,
      order.processRef,
      formatDatePt(order.report?.actionDate || order.scheduledDate),
      formatOrderTechniciansLabel(order, technicians),
      billing.billToName || order.customer.name,
      billing.billToNif || '',
      `${order.equipment.brand} ${order.equipment.type} (${order.equipment.serialNumber})`,
      billing.paymentTerms,
      totals.netSubtotal.toFixed(2).replace('.', ','),
      totals.totalVat.toFixed(2).replace('.', ','),
      totals.grandTotal.toFixed(2).replace('.', ','),
    ]
      .map(csvCell)
      .join(';');
  });

  const csvContent = '\uFEFF' + [headers.map(csvCell).join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `save21-faturacao-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface DocumentEmailPayload {
  to: string;
  subject: string;
  body: string;
  mailtoUrl: string;
  outlookUrl: string;
  pdfFilename: string;
}

export function buildServiceSheetEmailData(
  order: WorkOrder,
  technician?: Technician,
  supportTechnicians: Technician[] = []
): DocumentEmailPayload {
  const emails = parseRecipientEmails(order.customer.email || '');
  const to = emails.join(', ');
  const mailtoTo = emails.join(',');
  const outlookTo = emails.join(';');
  const pdfFilename = `Save21-Folha-Servico-${order.orderNumber}.pdf`;
  const subject = `Save21 AVAC · Folha de Serviço ${order.orderNumber} (${order.processRef})`;
  const teamNames = [technician, ...supportTechnicians]
    .filter((t): t is Technician => Boolean(t))
    .map((t) => t.name);
  const bodyLines: Array<string | null> = [
    `Exmo(a). Sr(a). ${order.customer.siteContact || order.customer.name},`,
    '',
    'Enviamos em anexo o relatório / folha de serviço da assistência técnica efetuada pela Save21:',
    `• Ordem de Trabalho: ${order.orderNumber} (Processo ${order.processRef})`,
    `• Data da Intervenção: ${formatDatePt(order.report?.actionDate || order.scheduledDate)}`,
    `• Técnico Save21: ${teamNames.length > 0 ? teamNames.join(' + ') : 'Equipa Técnica Save21'}`,
    `• Equipamento: ${order.equipment.brand} ${order.equipment.type} · Nº Série ${
      order.report?.confirmedSerialNumber || order.equipment.serialNumber || 'N/D'
    }`,
    `• Estado / Desfecho: ${order.report?.outcome || order.status}`,
    order.report?.technicalNotes ? `\nRelatório Técnico:\n${order.report.technicalNotes}` : null,
    '',
    `Segue em anexo o documento PDF (${pdfFilename}).`,
    '',
    'Com os melhores cumprimentos,',
    'Save21 · Assistência & Manutenção AVAC',
  ];
  const body = bodyLines.filter((line): line is string => line !== null).join('\n');

  return {
    to,
    subject,
    body,
    mailtoUrl: `mailto:${mailtoTo}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`,
    outlookUrl: `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(
      outlookTo
    )}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    pdfFilename,
  };
}

export function buildServiceSheetMailto(
  order: WorkOrder,
  technician?: Technician,
  supportTechnicians: Technician[] = []
): string {
  return buildServiceSheetEmailData(order, technician, supportTechnicians).mailtoUrl;
}

export function buildBillingSheetEmailData(order: WorkOrder): DocumentEmailPayload {
  const billing = order.billing;
  if (!billing) {
    return {
      to: '',
      subject: '',
      body: '',
      mailtoUrl: 'mailto:',
      outlookUrl: 'https://outlook.office.com/mail/deeplink/compose',
      pdfFilename: `Save21-Faturacao-${order.orderNumber}.pdf`,
    };
  }
  const totals = computeBillingTotals(billing.lines);
  const emails = parseRecipientEmails(billing.billToEmail || order.customer.email || '');
  const to = emails.join(', ');
  const mailtoTo = emails.join(',');
  const outlookTo = emails.join(';');
  const pdfFilename = `Save21-Faturacao-${billing.billingNumber}.pdf`;
  const subject = `Save21 AVAC · Folha de Faturação ${billing.billingNumber} (${order.orderNumber})`;
  const body = [
    `Exmo(a). Sr(a). ${billing.billToName || order.customer.name},`,
    '',
    `Segue em anexo o resumo e PDF da Folha de Faturação relativa à assistência ${order.orderNumber} (${order.processRef}):`,
    `• Nº Documento: ${billing.billingNumber}`,
    `• Data: ${formatDatePt(billing.issueDate)}`,
    `• Cliente: ${billing.billToName}`,
    `• Total s/ IVA: ${totals.netSubtotal.toFixed(2)} €`,
    `• Total c/ IVA: ${totals.grandTotal.toFixed(2)} €`,
    `• Condições: ${billing.paymentTerms}`,
    '',
    `Ficheiro PDF anexo: ${pdfFilename}`,
    '',
    'Com os melhores cumprimentos,',
    'Save21 · Assistência & Manutenção AVAC',
  ].join('\n');

  return {
    to,
    subject,
    body,
    mailtoUrl: `mailto:${mailtoTo}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`,
    outlookUrl: `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(
      outlookTo
    )}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    pdfFilename,
  };
}

export function buildBillingSheetMailto(order: WorkOrder): string {
  return buildBillingSheetEmailData(order).mailtoUrl;
}

export interface PartsDeptExportEntry {
  order: WorkOrder;
  part: NonNullable<WorkOrder['requestedParts']>[number];
  technicianLabel: string;
}

export function buildPartsDepartmentRequestText(entries: PartsDeptExportEntry[]): string {
  const lines = [
    'Save21 AVAC — Pedido de Peças ao Departamento de Peças',
    `Data: ${formatDatePt(new Date().toISOString().slice(0, 10))}`,
    '',
  ];
  for (const { order, part, technicianLabel } of entries) {
    const model = order.equipment.outdoorModel || order.equipment.indoorModel || 'N/D';
    lines.push(
      `• Req.: ${part.requisitionNumber || 'S/ Nº'} | OT: ${order.orderNumber} (${order.processRef}) | Técnico: ${technicianLabel}`,
      `  Cliente: ${order.customer.name}${order.customer.city ? ` · ${order.customer.city}` : ''}`,
      `  Equipamento: ${order.equipment.brand} ${order.equipment.type} · Mod. ${model} · S/N: ${
        order.equipment.serialNumber || 'N/D'
      }`,
      `  Peça: ${part.description} | Ref.: ${part.manufacturerRef || 'N/D'} | Qtd.: ${part.quantity} | Estado: ${part.status}`,
      ...(part.notes ? [`  Obs.: ${part.notes}`] : []),
      ''
    );
  }
  return lines.join('\n').trim();
}

export function buildPartsDepartmentReturnText(entries: PartsDeptExportEntry[]): string {
  const lines = [
    'Save21 AVAC — Devolução de Peças Não Necessárias ao Dept. Peças',
    `Data: ${formatDatePt(new Date().toISOString().slice(0, 10))}`,
    '',
  ];
  for (const { order, part, technicianLabel } of entries) {
    lines.push(
      `• Req.: ${part.requisitionNumber || 'S/ Nº'} | OT: ${order.orderNumber} (${order.processRef}) | Técnico: ${technicianLabel}`,
      `  Cliente: ${order.customer.name} | Marca: ${order.equipment.brand}`,
      `  Peça a Devolver: ${part.description} | Ref.: ${part.manufacturerRef || 'N/D'} | Qtd.: ${part.quantity}`,
      ''
    );
  }
  return lines.join('\n').trim();
}

export function parseRecipientEmails(raw = ''): string[] {
  return raw
    .split(/[;,]+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && !/\s/.test(item));
}

export interface PartsEmailPayload {
  to: string;
  subject: string;
  body: string;
  mailtoUrl: string;
  gmailUrl: string;
  outlookUrl: string;
  mode: 'request' | 'return';
  count: number;
}

export function buildPartsDepartmentEmailData(
  entries: PartsDeptExportEntry[],
  mode: 'request' | 'return',
  recipientEmail = ''
): PartsEmailPayload {
  const emails = parseRecipientEmails(recipientEmail);
  const to = emails.join(', ');
  const mailtoTo = emails.join(',');
  const outlookTo = emails.join(';');
  const subject =
    mode === 'return'
      ? `Save21 AVAC · Devolução de Peças ao Departamento de Peças (${entries.length})`
      : `Save21 AVAC · Requisição de Peças para Assistências (${entries.length})`;
  const body =
    mode === 'return'
      ? buildPartsDepartmentReturnText(entries)
      : buildPartsDepartmentRequestText(entries);
  return {
    to,
    subject,
    body,
    mailtoUrl: `mailto:${mailtoTo}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`,
    gmailUrl: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      mailtoTo
    )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    outlookUrl: `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(
      outlookTo
    )}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    mode,
    count: entries.length,
  };
}

export function buildPartsDepartmentMailto(
  entries: PartsDeptExportEntry[],
  mode: 'request' | 'return',
  recipientEmail = ''
): string {
  return buildPartsDepartmentEmailData(entries, mode, recipientEmail).mailtoUrl;
}

export interface CustomerScheduleEmailPayload {
  orderNumber: string;
  customerName: string;
  to: string;
  subject: string;
  body: string;
  mailtoUrl: string;
  outlookUrl: string;
}

export function formatPeriodScheduleText(period: WorkOrder['scheduledPeriod']): string {
  if (period === 'Manhã') return 'Manhã (08:30 – 12:30)';
  if (period === 'Tarde') return 'Tarde (14:00 – 18:00)';
  return 'Manhã/Tarde (Intermédio)';
}

export function buildCustomerScheduleEmailData(
  order: WorkOrder,
  technicians: Technician[]
): CustomerScheduleEmailPayload {
  const emails = parseRecipientEmails(order.customer.email || '');
  const to = emails.join(', ');
  const mailtoTo = emails.join(',');
  const outlookTo = emails.join(';');
  const techLabel = formatOrderTechniciansLabel(order, technicians);
  const technicianText =
    techLabel && techLabel !== 'Por atribuir' ? techLabel : 'Equipa Técnica Save21';
  const model = order.equipment.outdoorModel || order.equipment.indoorModel;
  const equipmentLine = [
    `${order.equipment.brand} ${order.equipment.type}`,
    model ? `Modelo: ${model}` : '',
    order.equipment.serialNumber ? `Nº Série: ${order.equipment.serialNumber}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const addressLine = [
    order.customer.address,
    order.customer.postalCode,
    order.customer.city,
  ]
    .filter(Boolean)
    .join(', ');

  const scheduledDateText = order.scheduledDate
    ? formatDatePt(order.scheduledDate)
    : 'A definir / Por agendar';
  const subject = order.scheduledDate
    ? `Save21 AVAC · Confirmação de Agendamento · ${order.orderNumber} (${scheduledDateText})`
    : `Save21 AVAC · Pedido de Assistência · ${order.orderNumber}`;

  const bodyLines: Array<string | null> = [
    `Exmo(a). Sr(a). ${order.customer.siteContact || order.customer.name},`,
    '',
    'Confirmamos o agendamento da assistência técnica Save21 com os seguintes dados:',
    `• Ordem de Trabalho: ${order.orderNumber} (Ref. Processo ${order.processRef})`,
    `• Data Agendada: ${scheduledDateText}`,
    `• Período Previsto: ${
      order.scheduledDate ? formatPeriodScheduleText(order.scheduledPeriod) : 'A definir'
    }`,
    `• Técnico Save21: ${technicianText}`,
    `• Equipamento: ${equipmentLine}`,
    addressLine ? `• Morada da Intervenção: ${addressLine}` : null,
    '',
    'Caso não seja possível assegurar a presença no local no período indicado, agradecemos que nos contacte com a maior brevidade para efetuarmos o reagendamento.',
    '',
    'Com os melhores cumprimentos,',
    'Save21 · Assistência & Manutenção AVAC',
  ];
  const body = bodyLines.filter((line): line is string => line !== null).join('\n');

  return {
    orderNumber: order.orderNumber,
    customerName: order.customer.name,
    to,
    subject,
    body,
    mailtoUrl: `mailto:${mailtoTo}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`,
    outlookUrl: `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(
      outlookTo
    )}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
  };
}

export function triggerMailto(mailtoUrl: string): void {
  try {
    const a = document.createElement('a');
    a.href = mailtoUrl;
    a.target = '_top';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    // Fallback silencioso se o iframe bloquear o protocolo mailto
  }
}

export interface FgasReportEntry {
  order: WorkOrder;
  actionDate: string;
  technicianName: string;
  technicianCert: string;
  gasType: string;
  chargedKg: number;
  recoveredKg: number;
  leakTestPassed: boolean;
}

export function downloadFgasCsv(entries: FgasReportEntry[], periodLabel = 'geral'): void {
  const headers = [
    'Data Intervenção',
    'Nº OT',
    'Ref. Processo',
    'Cliente / Obra',
    'Localidade',
    'Marca',
    'Tipo Equipamento',
    'Modelo',
    'Nº Série',
    'Técnico Responsável',
    'Nº Certificado FLU',
    'Tipo de Gás',
    'Carga Adicionada (kg)',
    'Gás Recuperado (kg)',
    'Ensaio Estanqueidade',
  ];

  const rows = entries.map((entry) => {
    const o = entry.order;
    const model =
      o.equipment.outdoorModel ||
      o.equipment.indoorModel ||
      o.report?.reportedEquipments?.[0]?.model ||
      '';
    const serial =
      o.report?.confirmedSerialNumber ||
      o.equipment.serialNumber ||
      o.report?.reportedEquipments?.[0]?.serialNumber ||
      '';
    return [
      formatDatePt(entry.actionDate),
      o.orderNumber,
      o.processRef,
      o.customer.name,
      o.customer.city,
      o.equipment.brand,
      o.equipment.type,
      model,
      serial,
      entry.technicianName,
      entry.technicianCert || 'N/D',
      entry.gasType,
      entry.chargedKg.toFixed(2).replace('.', ','),
      entry.recoveredKg.toFixed(2).replace('.', ','),
      entry.leakTestPassed ? 'Conforme (Sim)' : 'Não / N/A',
    ]
      .map(csvCell)
      .join(';');
  });

  const csvContent = '\uFEFF' + [headers.map(csvCell).join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeSlug = periodLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  a.href = url;
  a.download = `save21-fgas-${safeSlug || 'registo'}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface TechnicianMonthlyStatRow {
  technicianId: string;
  name: string;
  certNumber: string;
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  warrantyOrders: number;
  outOfWarrantyOrders: number;
  commissioningOrders: number;
  totalHours: number;
  totalKm: number;
  gasChargedKg: number;
  gasRecoveredKg: number;
  partsApplied: number;
  partsReturnedOrPending: number;
}

export function downloadTechnicianReportCsv(
  rows: TechnicianMonthlyStatRow[],
  periodLabel = 'geral'
): void {
  const headers = [
    'Técnico',
    'Certificado FLU',
    'OTs Atribuídas',
    'OTs Concluídas',
    'OTs Pendentes',
    'Em Garantia',
    'Fora de Garantia',
    'Arranque / Comiss.',
    'Horas em Obra (h)',
    'Deslocação (km)',
    'Gás Carregado (kg)',
    'Gás Recuperado (kg)',
    'Peças Aplicadas',
    'Peças Devolvidas / P/ Devolver',
  ];

  const csvRows = rows.map((r) =>
    [
      r.name,
      r.certNumber,
      r.totalOrders,
      r.completedOrders,
      r.pendingOrders,
      r.warrantyOrders,
      r.outOfWarrantyOrders,
      r.commissioningOrders,
      r.totalHours.toFixed(1).replace('.', ','),
      r.totalKm.toFixed(0),
      r.gasChargedKg.toFixed(2).replace('.', ','),
      r.gasRecoveredKg.toFixed(2).replace('.', ','),
      r.partsApplied,
      r.partsReturnedOrPending,
    ]
      .map(csvCell)
      .join(';')
  );

  const csvContent = '\uFEFF' + [headers.map(csvCell).join(';'), ...csvRows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeSlug = periodLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  a.href = url;
  a.download = `save21-relatorio-tecnicos-${safeSlug || 'geral'}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
