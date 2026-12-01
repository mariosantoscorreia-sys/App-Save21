import {
  NotificationKind,
  Technician,
  TechnicianNotification,
  TechnicianScheduleNote,
  WorkOrder,
} from '../types';
import { formatDatePt } from './formatters';

export function buildTechAssignmentMessage(
  order: WorkOrder,
  tech?: Technician,
  companionTechnicians: Technician[] = []
): string {
  const greeting = tech ? `Olá ${tech.name},` : 'Olá,';
  const model = order.equipment.outdoorModel || order.equipment.indoorModel || 'N/D';
  const companionsLine =
    companionTechnicians.length > 0
      ? `• Apoio / Equipa em Obra: ${companionTechnicians.map((c) => c.name).join(', ')}`
      : null;
  const activeParts = (order.requestedParts ?? []).filter(
    (p) =>
      p.status === 'Pedida ao Dept. Peças' ||
      p.status === 'Pronta para Levantamento' ||
      p.status === 'Entregue ao Técnico'
  );
  const partsLines =
    activeParts.length > 0
      ? [
          `• Peças p/ Levar (${activeParts.length}):`,
          ...activeParts.map(
            (p) =>
              `   - ${p.requisitionNumber ? `[${p.requisitionNumber}] ` : ''}${p.description}${
                p.manufacturerRef ? ` (Ref: ${p.manufacturerRef})` : ''
              } x${p.quantity} [${p.status}]`
          ),
        ]
      : [];
  return [
    `${greeting} foi-lhe atribuída a Ordem de Trabalho *${order.orderNumber}* (${order.processRef}) na plataforma Save21 AVAC.`,
    '',
    `• Cliente: ${order.customer.name}`,
    `• Morada: ${order.customer.address}, ${order.customer.postalCode} ${order.customer.city}`,
    `• Contacto: ${order.customer.siteContact || order.customer.name} (${order.customer.phone})`,
    `• Equipamento: ${order.equipment.brand} ${order.equipment.type} · Mod. ${model}`,
    `• Serviço: ${order.serviceType}${order.priority === 'Urgente' ? ' [URGENTE]' : ''}`,
    `• Avaria: ${order.reportedFault}`,
    `• Agendamento: ${formatDatePt(order.scheduledDate)} (${order.scheduledPeriod})`,
    ...(companionsLine ? [companionsLine] : []),
    ...partsLines,
  ].join('\n');
}

function normalizePortuguesePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('351')) return digits;
  if (digits.length === 9) return `351${digits}`;
  return digits;
}

export function buildWhatsAppTechUrl(
  order: WorkOrder,
  tech: Technician,
  companionTechnicians: Technician[] = []
): string {
  const cleanPhone = normalizePortuguesePhone(tech.phone);
  const text = buildTechAssignmentMessage(order, tech, companionTechnicians);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}

export function buildSmsTechHref(
  order: WorkOrder,
  tech: Technician,
  companionTechnicians: Technician[] = []
): string {
  const cleanPhone = tech.phone.replace(/\s+/g, '');
  const text = buildTechAssignmentMessage(order, tech, companionTechnicians);
  return `sms:${cleanPhone}?body=${encodeURIComponent(text)}`;
}

export function createNotificationForOrder(
  order: WorkOrder,
  kind: NotificationKind,
  actorName?: string,
  targetTechnicianId?: string
): TechnicianNotification {
  const titles: Record<NotificationKind, string> = {
    nova_ot: `Nova OT Atribuída · ${order.orderNumber}`,
    reatribuida: `OT Reatribuída · ${order.orderNumber}`,
    reagendada: `Agendamento Atualizado · ${order.orderNumber}`,
    urgente: `Assistência URGENTE · ${order.orderNumber}`,
    ot_concluida: `OT Concluída em Obra · ${order.orderNumber}`,
    aguarda_peca: `Aguarda Peça (Pedido Técnico) · ${order.orderNumber}`,
    peca_devolucao: `Devolução de Peça · ${order.orderNumber}`,
    conflito_agenda: `Conflito de Agenda · ${order.orderNumber}`,
  };

  const isManagerTarget =
    kind === 'ot_concluida' ||
    kind === 'aguarda_peca' ||
    kind === 'peca_devolucao' ||
    kind === 'conflito_agenda';
  const model = order.equipment.outdoorModel || order.equipment.indoorModel || '';
  const equipmentSummary = `${order.equipment.brand} ${order.equipment.type}${
    model ? ` (${model})` : ''
  }`;

  const message = isManagerTarget
    ? `${actorName || 'Técnico'} · ${order.customer.name} · ${equipmentSummary}`
    : `${order.customer.name} · ${equipmentSummary} · Agendado: ${formatDatePt(
        order.scheduledDate
      )} (${order.scheduledPeriod})`;

  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    technicianId: targetTechnicianId ?? order.technicianId,
    recipientRole: isManagerTarget ? 'gestor' : 'tecnico',
    actorName,
    orderId: order.id,
    orderNumber: order.orderNumber,
    processRef: order.processRef,
    customerName: order.customer.name,
    equipmentSummary,
    scheduledDate: order.scheduledDate,
    scheduledPeriod: order.scheduledPeriod,
    kind,
    title: titles[kind],
    message,
    createdAt: new Date().toISOString(),
    read: false,
  };
}

export function createConflictNotificationForOrder(
  order: WorkOrder,
  tech: Technician,
  note: TechnicianScheduleNote
): TechnicianNotification {
  const model = order.equipment.outdoorModel || order.equipment.indoorModel || '';
  const equipmentSummary = `${order.equipment.brand} ${order.equipment.type}${
    model ? ` (${model})` : ''
  }`;

  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    technicianId: tech.id,
    recipientRole: 'gestor',
    actorName: tech.name,
    orderId: order.id,
    orderNumber: order.orderNumber,
    processRef: order.processRef,
    customerName: order.customer.name,
    equipmentSummary,
    scheduledDate: order.scheduledDate,
    scheduledPeriod: order.scheduledPeriod,
    kind: 'conflito_agenda',
    title: `Conflito de Agenda · ${tech.name} em ${note.type}`,
    message: `${tech.name} tem ${note.type} ("${note.title}") em ${formatDatePt(
      note.date
    )} (${note.period}), em conflito com a ${order.orderNumber} (${order.customer.name}).`,
    createdAt: new Date().toISOString(),
    read: false,
  };
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
    });
  } catch {
    // Alguns browsers móveis exigem Service Worker para new Notification()
  }
}

export function formatRelativeTimePt(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'Agora mesmo';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `Há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Há ${hours}h`;
  return formatDatePt(isoDate);
}
