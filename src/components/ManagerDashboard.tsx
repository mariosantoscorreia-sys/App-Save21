import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileText,
  KeyRound,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  PackageOpen,
  Phone,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  BRANDS,
  Brand,
  ORDER_STATUSES,
  OrderStatus,
  PublicManagerProfile,
  SCHEDULE_PERIODS,
  SchedulePeriod,
  Technician,
  TechnicianNotification,
  TechnicianScheduleNote,
  WorkOrder,
} from '../types';
import {
  CustomerScheduleEmailPayload,
  PartsEmailPayload,
  buildCustomerScheduleEmailData,
  downloadBillingCsv,
  downloadWorkOrdersCsv,
  triggerMailto,
} from '../utils/exports';
import {
  cleanTelHref,
  computeBillingTotals,
  formatCurrencyEur,
  formatDatePt,
} from '../utils/formatters';
import {
  buildSmsTechHref,
  buildWhatsAppTechUrl,
  formatRelativeTimePt,
} from '../utils/notifications';
import { PORTUGAL_DISTRICT_NAMES } from '../data/portugalLocations';
import { getTechnicianScheduleConflicts } from '../utils/scheduleConflicts';
import {
  formatCustomerZoneAndCity,
  getOrderDistrict,
  getOrderLocationSortValue,
  isOrderUnscheduled,
} from '../utils/scheduling';
import {
  formatOrderTechniciansLabel,
  getOrderTechnicianIds,
  getOrderTechnicians,
  isTechnicianAssignedToOrder,
} from '../utils/technicians';
import { PartsDepartmentTab } from './PartsDepartmentTab';
import { ReportsAndFgasTab } from './ReportsAndFgasTab';
import {
  BillingStatusLabel,
  PriorityLabel,
  ServiceTypeLabel,
  StatusLabel,
} from './StatusBadge';
import { TeamScheduleBoard } from './TeamScheduleBoard';

interface ManagerDashboardProps {
  orders: WorkOrder[];
  technicians: Technician[];
  managers: PublicManagerProfile[];
  currentManagerId?: string;
  managerNotifications?: TechnicianNotification[];
  scheduleNotes?: TechnicianScheduleNote[];
  onSaveScheduleNotes?: (notes: TechnicianScheduleNote[]) => void;
  onDeleteScheduleNote?: (noteId: string) => void;
  isManagerNotifPanelOpen?: boolean;
  onMarkManagerNotificationRead?: (id: string) => void;
  onMarkAllManagerNotificationsRead?: () => void;
  lastAssignmentNotice?: {
    order: WorkOrder;
    technician: Technician;
    additionalTechnicians?: Technician[];
  } | null;
  onDismissAssignmentNotice: () => void;
  onCopyAssignmentMessage: (
    order: WorkOrder,
    technician: Technician,
    companionTechnicians?: Technician[]
  ) => void;
  onCreateNew: () => void;
  onCreateForSlot?: (
    technicianId: string,
    scheduledDate: string,
    scheduledPeriod: SchedulePeriod
  ) => void;
  onEditOrder: (order: WorkOrder) => void;
  onDuplicateOrder?: (order: WorkOrder) => void;
  onQuickUpdateOrder?: (order: WorkOrder) => void;
  onBatchScheduleOrders?: (orders: WorkOrder[], zoneLabel?: string) => void;
  onViewPdf: (order: WorkOrder) => void;
  onOpenBilling: (order: WorkOrder) => void;
  onViewBillingPdf: (order: WorkOrder) => void;
  onOpenCatalogModal?: () => void;
  onOpenManagerPinModal?: () => void;
  onDownloadBackup?: () => Promise<void> | void;
  demoEnabled?: boolean;
  onResetDemoData: () => void;
  onCreateTechnician: () => void;
  onEditTechnician: (technician: Technician) => void;
  onCreateManager: () => void;
  onEditManager: (manager: PublicManagerProfile) => void;
  partsDepartmentEmail?: string;
  onSavePartsDepartmentEmail?: (email: string) => void;
  lastPartsEmailPayload?: PartsEmailPayload | null;
  onDismissPartsEmailPayload?: () => void;
  onPartsEmailReady?: (payload: PartsEmailPayload) => void;
  lastCustomerEmailPayload?: CustomerScheduleEmailPayload | null;
  onDismissCustomerEmailPayload?: () => void;
  onNotifyToast?: (msg: string) => void;
}

function getOrderAccentBorder(order: WorkOrder): string {
  if (order.priority === 'Urgente' && order.status !== 'Concluído') {
    return 'border-l-4 border-l-red-500';
  }
  switch (order.status) {
    case 'Concluído':
      return 'border-l-4 border-l-emerald-500';
    case 'Aguarda Peça':
      return 'border-l-4 border-l-orange-500';
    case 'Em Diagnóstico':
      return 'border-l-4 border-l-[#164E87]';
    case 'Agendado':
      return 'border-l-4 border-l-indigo-500';
    case 'Novo':
    default:
      return 'border-l-4 border-l-sky-500';
  }
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  orders,
  technicians,
  managers,
  currentManagerId,
  managerNotifications = [],
  scheduleNotes = [],
  onSaveScheduleNotes,
  onDeleteScheduleNote,
  isManagerNotifPanelOpen = false,
  onMarkManagerNotificationRead,
  onMarkAllManagerNotificationsRead,
  lastAssignmentNotice,
  onDismissAssignmentNotice,
  onCopyAssignmentMessage,
  onCreateNew,
  onCreateForSlot,
  onEditOrder,
  onDuplicateOrder,
  onQuickUpdateOrder,
  onBatchScheduleOrders,
  onViewPdf,
  onOpenBilling,
  onViewBillingPdf,
  onOpenCatalogModal,
  onOpenManagerPinModal,
  onDownloadBackup,
  demoEnabled = false,
  onResetDemoData,
  onCreateTechnician,
  onEditTechnician,
  onCreateManager,
  onEditManager,
  partsDepartmentEmail,
  onSavePartsDepartmentEmail,
  lastPartsEmailPayload,
  onDismissPartsEmailPayload,
  onPartsEmailReady,
  lastCustomerEmailPayload,
  onDismissCustomerEmailPayload,
  onNotifyToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'PorAgendar' | 'Todos'>('Todos');
  const [techFilter, setTechFilter] = useState<string>('Todos');
  const [brandFilter, setBrandFilter] = useState<Brand | 'Todas'>('Todas');
  const [districtFilter, setDistrictFilter] = useState<string>('Todos');
  const [sortMode, setSortMode] = useState<'default' | 'location' | 'urgency'>('default');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<
    'orders' | 'schedule' | 'parts' | 'billing' | 'reports' | 'team'
  >('orders');
  const [confirmResetDemo, setConfirmResetDemo] = useState(false);
  const [localCustomerEmailPayload, setLocalCustomerEmailPayload] =
    useState<CustomerScheduleEmailPayload | null>(null);
  const [pendingQuickConflict, setPendingQuickConflict] = useState<{
    nextOrder: WorkOrder;
    conflictEntries: Array<{ tech: Technician; conflicts: TechnicianScheduleNote[] }>;
  } | null>(null);

  const activeCustomerEmailPayload = localCustomerEmailPayload ?? lastCustomerEmailPayload ?? null;

  const handleOpenCustomerScheduleEmail = (order: WorkOrder) => {
    const payload = buildCustomerScheduleEmailData(order, technicians);
    triggerMailto(payload.mailtoUrl);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(payload.body).catch(() => undefined);
    }
    setLocalCustomerEmailPayload(payload);
    onNotifyToast?.(`Email de agendamento preparado para ${order.customer.name} (texto copiado).`);
  };

  const attemptQuickUpdateOrder = (nextOrder: WorkOrder) => {
    if (!onQuickUpdateOrder) return;
    const conflictEntries =
      nextOrder.status !== 'Concluído'
        ? getOrderTechnicianIds(nextOrder)
            .map((id) => {
              const tech = technicians.find((t) => t.id === id);
              if (!tech) return null;
              const conflicts = getTechnicianScheduleConflicts(
                scheduleNotes,
                tech.id,
                nextOrder.scheduledDate,
                nextOrder.scheduledPeriod
              );
              return conflicts.length > 0 ? { tech, conflicts } : null;
            })
            .filter(
              (entry): entry is { tech: Technician; conflicts: TechnicianScheduleNote[] } =>
                Boolean(entry)
            )
        : [];
    if (conflictEntries.length > 0) {
      setPendingQuickConflict({ nextOrder, conflictEntries });
      return;
    }
    onQuickUpdateOrder(nextOrder);
  };

  const counts = useMemo(() => {
    return {
      Novo: orders.filter((o) => o.status === 'Novo').length,
      'Em Diagnóstico': orders.filter((o) => o.status === 'Em Diagnóstico').length,
      'Aguarda Peça': orders.filter((o) => o.status === 'Aguarda Peça').length,
      Agendado: orders.filter((o) => o.status === 'Agendado').length,
      Concluído: orders.filter((o) => o.status === 'Concluído').length,
    };
  }, [orders]);

  const unscheduledCount = useMemo(
    () => orders.filter((o) => isOrderUnscheduled(o)).length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = orders.filter((order) => {
      if (statusFilter === 'PorAgendar') {
        if (!isOrderUnscheduled(order)) return false;
      } else if (statusFilter !== 'Todos' && order.status !== statusFilter) {
        return false;
      }
      if (brandFilter === '__OUTRAS__') {
        if ((BRANDS as readonly string[]).includes(order.equipment.brand)) return false;
      } else if (brandFilter !== 'Todas' && order.equipment.brand !== brandFilter) {
        return false;
      }
      if (districtFilter !== 'Todos') {
        const orderDist = getOrderDistrict(order);
        if (districtFilter === '__SEM_DISTRITO__') {
          if (orderDist) return false;
        } else if (orderDist !== districtFilter) {
          return false;
        }
      }
      if (techFilter === 'SemTecnico' && getOrderTechnicianIds(order).length > 0) return false;
      if (
        techFilter !== 'Todos' &&
        techFilter !== 'SemTecnico' &&
        !isTechnicianAssignedToOrder(order, techFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        order.processRef.toLowerCase().includes(q) ||
        order.orderNumber.toLowerCase().includes(q) ||
        order.customer.name.toLowerCase().includes(q) ||
        order.customer.phone.toLowerCase().includes(q) ||
        order.customer.city.toLowerCase().includes(q) ||
        (order.customer.district ?? '').toLowerCase().includes(q) ||
        order.customer.postalCode.toLowerCase().includes(q) ||
        order.equipment.brand.toLowerCase().includes(q) ||
        order.equipment.indoorModel.toLowerCase().includes(q) ||
        order.equipment.outdoorModel.toLowerCase().includes(q) ||
        order.equipment.serialNumber.toLowerCase().includes(q) ||
        (order.requestedParts ?? []).some(
          (p) =>
            p.requisitionNumber.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            p.manufacturerRef.toLowerCase().includes(q)
        )
      );
    });

    if (sortMode === 'location') {
      return list.slice().sort((a, b) => {
        const locDiff = getOrderLocationSortValue(a).localeCompare(
          getOrderLocationSortValue(b),
          'pt-PT'
        );
        if (locDiff !== 0) return locDiff;
        if (a.priority === 'Urgente' && b.priority !== 'Urgente') return -1;
        if (b.priority === 'Urgente' && a.priority !== 'Urgente') return 1;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    }
    if (sortMode === 'urgency') {
      return list.slice().sort((a, b) => {
        if (a.status !== 'Concluído' && b.status !== 'Concluído') {
          if (a.priority === 'Urgente' && b.priority !== 'Urgente') return -1;
          if (b.priority === 'Urgente' && a.priority !== 'Urgente') return 1;
        }
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    }
    return list;
  }, [orders, searchQuery, statusFilter, brandFilter, districtFilter, techFilter, sortMode]);

  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(filteredOrders.length / pageSize)) : 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    if (pageSize <= 0) return filteredOrders;
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, pageSize, safeCurrentPage]);

  const partsStats = useMemo(() => {
    let total = 0;
    let active = 0;
    let returnsPending = 0;
    for (const o of orders) {
      for (const p of o.requestedParts ?? []) {
        total++;
        if (p.status === 'Para Devolver ao Dept. Peças') {
          returnsPending++;
        }
        if (p.status !== 'Aplicada na OT' && p.status !== 'Devolvida ao Dept. Peças') {
          active++;
        }
      }
    }
    return { total, active, returnsPending };
  }, [orders]);

  const getTechnician = (id: string) => technicians.find((t) => t.id === id);

  const billingEligibleOrders = useMemo(() => {
    return orders.filter(
      (o) => o.status === 'Concluído' || Boolean(o.report) || Boolean(o.billing)
    );
  }, [orders]);

  const billingStats = useMemo(() => {
    const withBilling = orders.filter((o) => Boolean(o.billing));
    const pendingToCreate = orders.filter(
      (o) => (o.status === 'Concluído' || Boolean(o.report)) && !o.billing
    ).length;
    const totalAmount = withBilling.reduce(
      (acc, o) => acc + computeBillingTotals(o.billing?.lines ?? []).grandTotal,
      0
    );
    return {
      createdCount: withBilling.length,
      pendingToCreate,
      totalAmount,
    };
  }, [orders]);

  const kpiCards: Array<{
    key: OrderStatus;
    label: string;
    value: number;
    icon: React.ReactNode;
    accentClass: string;
  }> = [
    {
      key: 'Novo',
      label: 'Pedidos Novos',
      value: counts.Novo,
      icon: <Sparkles className="h-4 w-4 text-sky-700" />,
      accentClass: 'text-sky-900',
    },
    {
      key: 'Em Diagnóstico',
      label: 'Em Diagnóstico',
      value: counts['Em Diagnóstico'],
      icon: <Wrench className="h-4 w-4 text-blue-700" />,
      accentClass: 'text-blue-900',
    },
    {
      key: 'Aguarda Peça',
      label: 'Aguarda Peça',
      value: counts['Aguarda Peça'],
      icon: <PackageOpen className="h-4 w-4 text-orange-600" />,
      accentClass: 'text-orange-800',
    },
    {
      key: 'Agendado',
      label: 'Agendados',
      value: counts.Agendado,
      icon: <CalendarClock className="h-4 w-4 text-slate-600" />,
      accentClass: 'text-slate-900',
    },
    {
      key: 'Concluído',
      label: 'Concluídos',
      value: counts.Concluído,
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
      accentClass: 'text-emerald-800',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Título e Ação Principal */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Painel de Gestão Técnica e Agendamento
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Gestão de garantias e pós-venda AVAC · Save21
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenManagerPinModal && (
            <button
              type="button"
              onClick={onOpenManagerPinModal}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Meu PIN
            </button>
          )}
          {onDownloadBackup && (
            <button
              type="button"
              onClick={() => void onDownloadBackup()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Backup
            </button>
          )}
          {demoEnabled &&
            (confirmResetDemo ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1">
                <span className="text-[11px] font-semibold text-red-900">
                  Repor dados iniciais?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetDemo(false);
                    onResetDemoData();
                  }}
                  className="min-h-[32px] rounded bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetDemo(false)}
                  className="min-h-[32px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetDemo(true)}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Repor Demo
              </button>
            ))}
          <button
            type="button"
            onClick={onCreateNew}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#164E87] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123F6D] shadow-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Novo Pedido (OT)
          </button>
        </div>
      </div>

      {/* Painel de Notificações de Retorno dos Técnicos */}
      {isManagerNotifPanelOpen && (
        <section
          aria-label="Notificações da equipa técnica"
          className="rounded-xl border border-blue-200 bg-white p-4 shadow-xs space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#164E87]">
                Alertas da Equipa no Terreno
              </h2>
              <p className="text-xs text-slate-500">
                Registos concluídos, pedidos em Aguarda Peça ou alertas de conflito de agenda.
              </p>
            </div>
            {managerNotifications.some((n) => !n.read) && onMarkAllManagerNotificationsRead && (
              <button
                type="button"
                onClick={onMarkAllManagerNotificationsRead}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Marcar todas como lidas
              </button>
            )}
          </div>

          {managerNotifications.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              Sem alertas de retorno técnico até ao momento.
            </p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {managerNotifications.slice(0, 15).map((notif) => {
                const targetOrder = orders.find((o) => o.id === notif.orderId);
                return (
                  <div
                    key={notif.id}
                    className={`rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                      notif.read
                        ? 'border-slate-200 bg-slate-50/70 text-slate-600'
                        : notif.kind === 'conflito_agenda'
                          ? 'border-red-300 bg-red-50/80 text-red-950'
                          : notif.kind === 'aguarda_peca'
                            ? 'border-orange-200 bg-orange-50/70 text-orange-950'
                            : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        {!notif.read && (
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              notif.kind === 'conflito_agenda' ? 'bg-red-600' : 'bg-[#164E87]'
                            }`}
                          />
                        )}
                        <span className="font-bold">{notif.title}</span>
                        <span className="text-[11px] opacity-75">
                          · {formatRelativeTimePt(notif.createdAt)}
                        </span>
                      </div>
                      <p>{notif.message}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {targetOrder && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onMarkManagerNotificationRead && !notif.read) {
                              onMarkManagerNotificationRead(notif.id);
                            }
                            onEditOrder(targetOrder);
                          }}
                          className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          Abrir OT
                        </button>
                      )}
                      {targetOrder && targetOrder.status === 'Concluído' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onMarkManagerNotificationRead && !notif.read) {
                              onMarkManagerNotificationRead(notif.id);
                            }
                            onOpenBilling(targetOrder);
                          }}
                          className="min-h-[34px] rounded-lg bg-[#164E87] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                        >
                          Faturar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Aviso de Notificação Enviada ao Técnico + Envio Externo (WhatsApp / SMS / Copiar) */}
      {lastAssignmentNotice && (() => {
        const notifiedTeam = [
          lastAssignmentNotice.technician,
          ...(lastAssignmentNotice.additionalTechnicians ?? []),
        ].filter(
          (techItem, idx, arr) => arr.findIndex((t) => t.id === techItem.id) === idx
        );
        const fullOrderTeam = getOrderTechnicians(lastAssignmentNotice.order, technicians);
        const teamContext = fullOrderTeam.length > 0 ? fullOrderTeam : notifiedTeam;

        return (
          <section
            aria-label="Notificação ao técnico"
            className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 sm:p-4 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Bell className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-950 space-y-0.5">
                  <p className="font-bold">
                    Alerta enviado na plataforma para{' '}
                    {notifiedTeam.map((t) => t.name).join(' + ')} (
                    {lastAssignmentNotice.order.orderNumber})
                  </p>
                  <p className="text-emerald-800">
                    Pretende avisar também diretamente no telemóvel{' '}
                    {notifiedTeam.length > 1 ? 'dos técnicos' : 'do técnico'}?
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissAssignmentNotice}
                aria-label="Fechar aviso"
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-emerald-800 hover:bg-emerald-100 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {notifiedTeam.map((targetTech) => {
                const companions = teamContext.filter((t) => t.id !== targetTech.id);
                const shortName = targetTech.name.split(' ')[0];
                return (
                  <div
                    key={targetTech.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-white/70 px-3 py-2"
                  >
                    {notifiedTeam.length > 1 && (
                      <span className="text-xs font-semibold text-emerald-950">
                        {targetTech.name}
                      </span>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={buildWhatsAppTechUrl(
                          lastAssignmentNotice.order,
                          targetTech,
                          companions
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {notifiedTeam.length > 1
                          ? `WhatsApp (${shortName})`
                          : 'Enviar WhatsApp'}
                      </a>
                      <a
                        href={buildSmsTechHref(
                          lastAssignmentNotice.order,
                          targetTech,
                          companions
                        )}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                      >
                        {notifiedTeam.length > 1 ? `SMS (${shortName})` : 'Enviar SMS'}
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          onCopyAssignmentMessage(
                            lastAssignmentNotice.order,
                            targetTech,
                            companions
                          )
                        }
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {notifiedTeam.length > 1 ? `Copiar (${shortName})` : 'Copiar Mensagem'}
                      </button>
                    </div>
                  </div>
                );
              })}

              {(() => {
                const clientMail = buildCustomerScheduleEmailData(
                  lastAssignmentNotice.order,
                  technicians
                );
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white/90 px-3 py-2">
                    <div className="text-xs text-slate-800">
                      <span className="font-semibold text-[#164E87]">
                        Confirmar agendamento ao cliente ({lastAssignmentNotice.order.customer.name})
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        {clientMail.to
                          ? `Email: ${clientMail.to}`
                          : 'Sem email preenchido na ficha — pode introduzir no Outlook'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={clientMail.mailtoUrl}
                        target="_top"
                        rel="noopener noreferrer"
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D]"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        Abrir Outlook (App)
                      </a>
                      <a
                        href={clientMail.outlookUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#164E87] hover:bg-blue-50"
                      >
                        Outlook Web
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard
                            ?.writeText(clientMail.body)
                            .then(() =>
                              onNotifyToast?.('Texto do agendamento copiado para enviar ao cliente.')
                            )
                            .catch(() => undefined);
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar Texto
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </section>
        );
      })()}

      {/* Banner de Envio de Email de Agendamento ao Cliente */}
      {activeCustomerEmailPayload && (
        <section
          aria-label="Enviar email de agendamento ao cliente"
          className="rounded-xl border border-blue-200 bg-blue-50/90 p-3.5 sm:p-4 flex flex-col gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="text-xs text-slate-900 space-y-0.5">
              <p className="font-bold text-[#164E87]">
                Email de confirmação de agendamento · {activeCustomerEmailPayload.orderNumber} (
                {activeCustomerEmailPayload.customerName})
              </p>
              <p className="text-slate-600">
                {activeCustomerEmailPayload.to
                  ? `Destinatário: ${activeCustomerEmailPayload.to} · `
                  : 'Sem email na ficha do cliente · '}
                Se o Outlook não abriu automaticamente no seu computador, escolha abaixo:
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLocalCustomerEmailPayload(null);
                onDismissCustomerEmailPayload?.();
              }}
              aria-label="Fechar aviso de email ao cliente"
              className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-blue-100 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={activeCustomerEmailPayload.mailtoUrl}
              target="_top"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D]"
            >
              <Mail className="h-3.5 w-3.5" />
              Abrir Outlook (App)
            </a>
            <a
              href={activeCustomerEmailPayload.outlookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#164E87] hover:bg-blue-50"
            >
              Abrir Outlook Web
            </a>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(activeCustomerEmailPayload.body)
                  .then(() =>
                    onNotifyToast?.('Texto do agendamento copiado para a área de transferência.')
                  )
                  .catch(() => undefined);
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5 text-[#164E87]" />
              Copiar Texto
            </button>
          </div>
        </section>
      )}

      {/* Banner de Envio de Email ao Departamento de Peças */}
      {lastPartsEmailPayload && (
        <section
          aria-label="Enviar email ao Departamento de Peças"
          className="rounded-xl border border-blue-200 bg-blue-50/90 p-3.5 sm:p-4 flex flex-col gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="text-xs text-slate-900 space-y-0.5">
              <p className="font-bold text-[#164E87]">
                {lastPartsEmailPayload.mode === 'return'
                  ? `Email de devolução pronto para o Departamento de Peças (${lastPartsEmailPayload.count} item/ns)`
                  : `Pedido de peças pronto para enviar por email (${lastPartsEmailPayload.count} item/ns)`}
              </p>
              <p className="text-slate-600">
                {lastPartsEmailPayload.to
                  ? `Destinatários: ${lastPartsEmailPayload.to} · `
                  : ''}
                Se o Outlook não abriu automaticamente no seu computador, escolha abaixo:
              </p>
            </div>
            {onDismissPartsEmailPayload && (
              <button
                type="button"
                onClick={onDismissPartsEmailPayload}
                aria-label="Fechar aviso de email"
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-blue-100 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={lastPartsEmailPayload.mailtoUrl}
              target="_top"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D]"
            >
              <FileText className="h-3.5 w-3.5" />
              Abrir Outlook (App)
            </a>
            <a
              href={lastPartsEmailPayload.outlookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#164E87] hover:bg-blue-50"
            >
              Abrir Outlook Web
            </a>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(lastPartsEmailPayload.body)
                  .then(() =>
                    onNotifyToast?.('Texto do pedido copiado para a área de transferência.')
                  )
                  .catch(() => undefined);
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5 text-[#164E87]" />
              Copiar Texto
            </button>
          </div>
        </section>
      )}

      {/* 5 Indicadores (KPIs) */}
      <section aria-label="Indicadores de assistência">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {kpiCards.map((kpi) => {
            const isActive = statusFilter === kpi.key;
            return (
              <button
                key={kpi.key}
                type="button"
                onClick={() => {
                  setActiveTab('orders');
                  setStatusFilter(isActive ? 'Todos' : kpi.key);
                }}
                className={`rounded-xl border p-4 text-left shadow-xs transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#164E87] bg-blue-50/90 ring-1 ring-[#164E87]/15'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 truncate">{kpi.label}</span>
                  {kpi.icon}
                </div>
                <p className={`mt-2 text-2xl font-bold tabular-nums ${kpi.accentClass}`}>
                  {kpi.value}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Separadores: Ordens de Trabalho vs Faturação vs Equipa Técnica */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-300/80 overflow-x-auto">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`min-h-[44px] px-4 py-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'orders'
                ? 'border-[#164E87] text-[#164E87]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Ordens de Trabalho ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'schedule'
                ? 'border-[#164E87] text-[#164E87]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            Agenda Equipa
            {unscheduledCount > 0 && (
              <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-900 tabular-nums">
                {unscheduledCount} por agendar
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('parts')}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'parts'
                ? 'border-[#164E87] text-[#164E87]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="h-4 w-4" />
            Peças & Devoluções ({partsStats.active})
            {partsStats.returnsPending > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                {partsStats.returnsPending} dev.
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('billing')}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'billing'
                ? 'border-[#164E87] text-[#164E87]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Receipt className="h-4 w-4" />
            Faturação ({billingStats.createdCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'reports'
                ? 'border-[#164E87] text-[#164E87]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Relatórios & F-GAS
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('team')}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'team'
                ? 'border-[#164E87] text-[#164E87]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="h-4 w-4" />
            Equipa Técnica ({technicians.length})
          </button>
        </div>
      </div>

      {activeTab === 'orders' ? (
        <div className="space-y-4">
          {/* Barra de Filtros Rápidos */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Pesquisar OT, localidade, cliente..."
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <select
                aria-label="Filtrar por estado"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as OrderStatus | 'PorAgendar' | 'Todos');
                  setCurrentPage(1);
                }}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              >
                <option value="Todos">Todos os Estados</option>
                <option value="PorAgendar">Por Agendar ({unscheduledCount})</option>
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por zona ou distrito"
                value={districtFilter}
                onChange={(e) => {
                  setDistrictFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              >
                <option value="Todos">Todos os Distritos</option>
                {PORTUGAL_DISTRICT_NAMES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
                <option value="__SEM_DISTRITO__">Sem Distrito</option>
              </select>

              <select
                aria-label="Filtrar por técnico"
                value={techFilter}
                onChange={(e) => {
                  setTechFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              >
                <option value="Todos">Todos os Técnicos</option>
                <option value="SemTecnico">Por atribuir</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por marca"
                value={brandFilter}
                onChange={(e) => {
                  setBrandFilter(e.target.value as Brand | 'Todas');
                  setCurrentPage(1);
                }}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              >
                <option value="Todas">Todas as Marcas</option>
                {BRANDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
                <option value="__OUTRAS__">Outra (Personalizada)</option>
              </select>

              <select
                aria-label="Ordenar ordens de trabalho"
                value={sortMode}
                onChange={(e) => {
                  setSortMode(e.target.value as 'default' | 'location' | 'urgency');
                  setCurrentPage(1);
                }}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              >
                <option value="default">Ordenar: Mais Recentes</option>
                <option value="location">Agrupar por Distrito/Localidade</option>
                <option value="urgency">Urgentes Primeiro</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-600 tabular-nums">
                A mostrar <strong>{paginatedOrders.length}</strong> de{' '}
                <strong>{filteredOrders.length}</strong>{' '}
                {filteredOrders.length === 1 ? 'ordem' : 'ordens'}
                {filteredOrders.length !== orders.length ? ` (total: ${orders.length})` : ''}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  aria-label="Registos por página"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
                >
                  <option value={25}>25 / pág.</option>
                  <option value={50}>50 / pág.</option>
                  <option value={0}>Mostrar todas</option>
                </select>
                <button
                  type="button"
                  disabled={filteredOrders.length === 0}
                  onClick={() => {
                    downloadWorkOrdersCsv(filteredOrders, technicians);
                    onNotifyToast?.(`Exportadas ${filteredOrders.length} OTs para CSV.`);
                  }}
                  className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar CSV
                </button>
              </div>
            </div>
          </div>

          {unscheduledCount > 0 && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2 text-sky-950">
                <MapPin className="h-4 w-4 text-[#164E87] shrink-0" />
                <span>
                  Tem <strong>{unscheduledCount}</strong>{' '}
                  {unscheduledCount === 1
                    ? 'OT em carteira sem agendamento.'
                    : 'OTs em carteira sem agendamento.'}{' '}
                  Pode agrupá-las por localidade para definir o dia.
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {statusFilter !== 'PorAgendar' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('PorAgendar');
                      setSortMode('location');
                    }}
                    className="min-h-[34px] rounded-lg border border-sky-300 bg-white px-3 py-1 font-semibold text-[#164E87] hover:bg-sky-100 cursor-pointer"
                  >
                    Filtrar Por Agendar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('schedule')}
                  className="min-h-[34px] rounded-lg bg-[#164E87] px-3 py-1 font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                >
                  Gerir por Localidade na Agenda
                </button>
              </div>
            </div>
          )}

          {/* Lista vazia */}
          {filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs">
              <p className="text-sm font-semibold text-slate-900">
                Nenhuma ordem de trabalho encontrada com os filtros atuais.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Limpe os filtros ou registe um novo pedido de assistência técnica.
              </p>
              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('Todos');
                    setDistrictFilter('Todos');
                    setTechFilter('Todos');
                    setBrandFilter('Todas');
                    setCurrentPage(1);
                  }}
                  className="min-h-[40px] rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Limpar Filtros
                </button>
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="min-h-[40px] rounded-lg bg-[#164E87] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                >
                  Novo Pedido (OT)
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Tabela Desktop */}
              <div className="hidden lg:block rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">OT / Ref. Processo</th>
                        <th className="py-3 px-4">Cliente / Obra</th>
                        <th className="py-3 px-4">Equipamento</th>
                        <th className="py-3 px-4">Técnico & Agenda</th>
                        <th className="py-3 px-4">Estado & Tipo</th>
                        <th className="py-3 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {paginatedOrders.map((order) => {
                        const tech = getTechnician(order.technicianId);
                        const assignedTeam = getOrderTechnicians(order, technicians);
                        const extraTechs = assignedTeam.filter((t) => t.id !== order.technicianId);
                        const availableExtraTechs = technicians.filter(
                          (t) =>
                            t.id !== order.technicianId &&
                            !(order.additionalTechnicianIds ?? []).includes(t.id)
                        );
                        const rowConflictEntries =
                          order.status !== 'Concluído'
                            ? assignedTeam
                                .map((t) => ({
                                  tech: t,
                                  conflicts: getTechnicianScheduleConflicts(
                                    scheduleNotes,
                                    t.id,
                                    order.scheduledDate,
                                    order.scheduledPeriod
                                  ),
                                }))
                                .filter((e) => e.conflicts.length > 0)
                            : [];
                        return (
                          <tr key={order.id} className={`hover:bg-slate-50/80 transition-colors ${getOrderAccentBorder(order)}`}>
                            <td className="py-3.5 px-4 align-top">
                              <div className="font-mono font-semibold text-slate-900 tabular-nums">
                                {order.orderNumber}
                              </div>
                              <div className="font-mono text-xs text-slate-500 mt-0.5 tabular-nums">
                                {order.processRef}
                              </div>
                              {order.createdBy && (
                                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                  Criada por:{' '}
                                  <span className="font-medium text-slate-700">
                                    {order.createdBy}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 align-top max-w-[260px]">
                              <div className="font-semibold text-slate-900 truncate">
                                {order.customer.name}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5 truncate flex items-center gap-1.5">
                                <span className="truncate">
                                  {formatCustomerZoneAndCity(order.customer) || order.customer.address}
                                </span>
                                <span>·</span>
                                <a
                                  href={cleanTelHref(order.customer.phone)}
                                  className="inline-flex items-center gap-1 font-mono text-[#164E87] hover:underline shrink-0"
                                  title={`Ligar para ${order.customer.phone}`}
                                >
                                  <Phone className="h-3 w-3" />
                                  {order.customer.phone}
                                </a>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              <div className="font-semibold text-slate-900">
                                {order.equipment.brand}{' '}
                                <span className="font-normal text-slate-600">
                                  · {order.equipment.type}
                                </span>
                              </div>
                              <div className="font-mono text-xs text-slate-500 mt-0.5">
                                {order.equipment.outdoorModel || order.equipment.indoorModel || '—'}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              {!order.scheduledDate ? (
                                <div className="space-y-1.5">
                                  <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
                                    <CalendarClock className="h-3 w-3" />
                                    Por Agendar
                                  </span>
                                  {order.status !== 'Concluído' && (
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => onEditOrder(order)}
                                        className="text-[11px] font-semibold text-[#164E87] hover:underline cursor-pointer"
                                      >
                                        Definir data e técnico →
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : onQuickUpdateOrder && order.status !== 'Concluído' ? (
                                <div className="space-y-1.5">
                                  <select
                                    aria-label={`Técnico para ${order.orderNumber}`}
                                    value={order.technicianId}
                                    onChange={(e) => {
                                      const nextTechId = e.target.value;
                                      const nextAdditional = (
                                        order.additionalTechnicianIds ?? []
                                      ).filter((id) => id !== nextTechId);
                                      attemptQuickUpdateOrder({
                                        ...order,
                                        technicianId: nextTechId,
                                        additionalTechnicianIds:
                                          nextAdditional.length > 0 ? nextAdditional : undefined,
                                        status:
                                          nextTechId && order.status === 'Novo'
                                            ? 'Agendado'
                                            : order.status,
                                      });
                                    }}
                                    className={`w-full max-w-[185px] rounded-md border px-2 py-1 text-xs font-medium focus:border-[#164E87] focus:outline-none cursor-pointer ${
                                      rowConflictEntries.length > 0
                                        ? 'border-amber-400 bg-amber-50 text-amber-950'
                                        : order.technicianId
                                          ? 'border-slate-200 bg-white text-slate-900'
                                          : 'border-orange-300 bg-orange-50 text-orange-900'
                                    }`}
                                  >
                                    <option value="">Por atribuir</option>
                                    {technicians.map((t) => {
                                      const tConflicts = getTechnicianScheduleConflicts(
                                        scheduleNotes,
                                        t.id,
                                        order.scheduledDate,
                                        order.scheduledPeriod
                                      );
                                      return (
                                        <option key={t.id} value={t.id}>
                                          {t.name}
                                          {tConflicts.length > 0
                                            ? ` (Indisp.: ${tConflicts[0].type})`
                                            : ''}
                                        </option>
                                      );
                                    })}
                                  </select>

                                  {extraTechs.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1 max-w-[185px]">
                                      {extraTechs.map((extra) => (
                                        <span
                                          key={extra.id}
                                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-900"
                                        >
                                          + {extra.name}
                                          <button
                                            type="button"
                                            aria-label={`Remover apoio ${extra.name}`}
                                            onClick={() => {
                                              const nextAdditional = (
                                                order.additionalTechnicianIds ?? []
                                              ).filter((id) => id !== extra.id);
                                              onQuickUpdateOrder({
                                                ...order,
                                                additionalTechnicianIds:
                                                  nextAdditional.length > 0
                                                    ? nextAdditional
                                                    : undefined,
                                              });
                                            }}
                                            className="rounded hover:bg-blue-200/70 p-0.5 cursor-pointer"
                                          >
                                            <X className="h-2.5 w-2.5" />
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  {order.technicianId && availableExtraTechs.length > 0 && (
                                    <select
                                      aria-label={`Adicionar 2º técnico para ${order.orderNumber}`}
                                      value=""
                                      onChange={(e) => {
                                        const addedId = e.target.value;
                                        if (!addedId) return;
                                        const nextAdditional = [
                                          ...(order.additionalTechnicianIds ?? []),
                                          addedId,
                                        ];
                                        attemptQuickUpdateOrder({
                                          ...order,
                                          additionalTechnicianIds: nextAdditional,
                                          status: order.status === 'Novo' ? 'Agendado' : order.status,
                                        });
                                      }}
                                      className="w-full max-w-[185px] rounded-md border border-dashed border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 focus:border-[#164E87] focus:outline-none cursor-pointer"
                                    >
                                      <option value="">+ 2º técnico / apoio...</option>
                                      {availableExtraTechs.map((t) => {
                                        const tConflicts = getTechnicianScheduleConflicts(
                                          scheduleNotes,
                                          t.id,
                                          order.scheduledDate,
                                          order.scheduledPeriod
                                        );
                                        return (
                                          <option key={t.id} value={t.id}>
                                            + {t.name}
                                            {tConflicts.length > 0
                                              ? ` (Indisp.: ${tConflicts[0].type})`
                                              : ''}
                                          </option>
                                        );
                                      })}
                                    </select>
                                  )}

                                  <div className="flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                                    <span>{formatDatePt(order.scheduledDate)}</span>
                                    <span>·</span>
                                    <select
                                      aria-label={`Período para ${order.orderNumber}`}
                                      value={order.scheduledPeriod}
                                      onChange={(e) =>
                                        attemptQuickUpdateOrder({
                                          ...order,
                                          scheduledPeriod: e.target.value as SchedulePeriod,
                                        })
                                      }
                                      className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[11px] text-slate-700 focus:border-[#164E87] focus:outline-none cursor-pointer"
                                    >
                                      {SCHEDULE_PERIODS.map((p) => (
                                        <option key={p} value={p}>
                                          {p}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  {rowConflictEntries.map((entry) => (
                                    <div
                                      key={entry.tech.id}
                                      className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900"
                                    >
                                      <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                                      Conflito ({entry.tech.name.split(' ')[0]}):{' '}
                                      {entry.conflicts[0].type} ({entry.conflicts[0].title})
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <>
                                  <div className="font-medium text-slate-900">
                                    {assignedTeam.length > 0 ? (
                                      formatOrderTechniciansLabel(order, technicians)
                                    ) : (
                                      <span className="text-orange-700">Por atribuir</span>
                                    )}
                                  </div>
                                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                    {formatDatePt(order.scheduledDate)} · {order.scheduledPeriod}
                                  </div>
                                  {rowConflictEntries.map((entry) => (
                                    <div
                                      key={entry.tech.id}
                                      className="mt-1 inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900"
                                    >
                                      <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                                      Conflito ({entry.tech.name.split(' ')[0]}):{' '}
                                      {entry.conflicts[0].type}
                                    </div>
                                  ))}
                                </>
                              )}
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <StatusLabel status={order.status} />
                                <PriorityLabel priority={order.priority} />
                                <ServiceTypeLabel serviceType={order.serviceType} />
                                {order.billing && (
                                  <BillingStatusLabel status={order.billing.status} />
                                )}
                                {order.requestedParts && order.requestedParts.length > 0 && (() => {
                                  const returnCount = order.requestedParts.filter(
                                    (p) => p.status === 'Para Devolver ao Dept. Peças'
                                  ).length;
                                  const firstReq = order.requestedParts.find(
                                    (p) => p.requisitionNumber
                                  )?.requisitionNumber;
                                  return returnCount > 0 ? (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                                      <RotateCcw className="h-3 w-3" />
                                      Devolver peça ({returnCount})
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-900">
                                      <Package className="h-3 w-3" />
                                      Peças: {order.requestedParts.length}
                                      {firstReq ? ` · ${firstReq}` : ''}
                                    </span>
                                  );
                                })()}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 align-top text-right">
                              <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                                {assignedTeam.map((assignedTech) => {
                                  const companions = assignedTeam.filter(
                                    (t) => t.id !== assignedTech.id
                                  );
                                  return (
                                    <a
                                      key={assignedTech.id}
                                      href={buildWhatsAppTechUrl(order, assignedTech, companions)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={`Enviar OT por WhatsApp para ${assignedTech.name}`}
                                      aria-label={`Enviar OT por WhatsApp para ${assignedTech.name}`}
                                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                                    >
                                      <MessageCircle className="h-3.5 w-3.5" />
                                      {assignedTeam.length > 1
                                        ? `WhatsApp (${assignedTech.name.split(' ')[0]})`
                                        : 'WhatsApp'}
                                    </a>
                                  );
                                })}
                                {order.status !== 'Concluído' && Boolean(order.scheduledDate) && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenCustomerScheduleEmail(order)}
                                    title={
                                      order.customer.email
                                        ? `Enviar email de agendamento para ${order.customer.email}`
                                        : 'Preparar email de agendamento para o cliente'
                                    }
                                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#164E87] hover:bg-blue-50 cursor-pointer"
                                  >
                                    <Mail className="h-3.5 w-3.5" />
                                    Email Cliente
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onEditOrder(order)}
                                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  Editar
                                </button>
                                {onDuplicateOrder && (
                                  <button
                                    type="button"
                                    onClick={() => onDuplicateOrder(order)}
                                    title={`Duplicar ${order.orderNumber} para nova visita`}
                                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                    Duplicar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onViewPdf(order)}
                                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-100 cursor-pointer"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  Folha A4
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenBilling(order)}
                                  className={`min-h-[36px] inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                                    order.billing
                                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                      : order.report || order.status === 'Concluído'
                                        ? 'bg-[#164E87] text-white hover:bg-[#123F6D]'
                                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                  {order.billing ? 'Faturação' : 'Faturar'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Cartões Mobile / Tablet */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
                {paginatedOrders.map((order) => {
                  const assignedTeam = getOrderTechnicians(order, technicians);
                  const extraTechs = assignedTeam.filter((t) => t.id !== order.technicianId);
                  const availableExtraTechs = technicians.filter(
                    (t) =>
                      t.id !== order.technicianId &&
                      !(order.additionalTechnicianIds ?? []).includes(t.id)
                  );
                  const cardConflictEntries =
                    order.status !== 'Concluído'
                      ? assignedTeam
                          .map((t) => ({
                            tech: t,
                            conflicts: getTechnicianScheduleConflicts(
                              scheduleNotes,
                              t.id,
                              order.scheduledDate,
                              order.scheduledPeriod
                            ),
                          }))
                          .filter((e) => e.conflicts.length > 0)
                      : [];
                  return (
                    <article
                      key={order.id}
                      className={`rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 ${getOrderAccentBorder(order)}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-mono text-slate-500 tabular-nums">
                            {order.orderNumber} · {order.processRef}
                          </div>
                          {order.createdBy && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Criada por:{' '}
                              <span className="font-medium text-slate-700">{order.createdBy}</span>
                            </div>
                          )}
                          <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                            {order.customer.name}
                          </h3>
                        </div>
                        <PriorityLabel priority={order.priority} />
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <p>
                          <span className="font-semibold text-slate-800">
                            {order.equipment.brand}
                          </span>{' '}
                          · {order.equipment.type} (
                          <span className="font-mono">
                            {order.equipment.outdoorModel || order.equipment.indoorModel || '—'}
                          </span>
                          )
                        </p>
                        <p>
                          {order.customer.address}
                          {formatCustomerZoneAndCity(order.customer)
                            ? `, ${formatCustomerZoneAndCity(order.customer)}`
                            : ''}{' '}
                          ·{' '}
                          <a
                            href={cleanTelHref(order.customer.phone)}
                            className="inline-flex items-center gap-1 font-mono font-medium text-[#164E87] hover:underline"
                          >
                            <Phone className="h-3 w-3" />
                            {order.customer.phone}
                          </a>
                        </p>
                        {!order.scheduledDate ? (
                          <div className="pt-1 flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
                              <CalendarClock className="h-3 w-3" />
                              Por Agendar
                            </span>
                            {order.status !== 'Concluído' && (
                              <button
                                type="button"
                                onClick={() => onEditOrder(order)}
                                className="text-[11px] font-semibold text-[#164E87] hover:underline cursor-pointer"
                              >
                                Definir data e técnico →
                              </button>
                            )}
                          </div>
                        ) : onQuickUpdateOrder && order.status !== 'Concluído' ? (
                          <div className="pt-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                aria-label={`Técnico para ${order.orderNumber}`}
                                value={order.technicianId}
                                onChange={(e) => {
                                  const nextTechId = e.target.value;
                                  const nextAdditional = (
                                    order.additionalTechnicianIds ?? []
                                  ).filter((id) => id !== nextTechId);
                                  attemptQuickUpdateOrder({
                                    ...order,
                                    technicianId: nextTechId,
                                    additionalTechnicianIds:
                                      nextAdditional.length > 0 ? nextAdditional : undefined,
                                    status:
                                      nextTechId && order.status === 'Novo'
                                        ? 'Agendado'
                                        : order.status,
                                  });
                                }}
                                className={`min-h-[34px] rounded-md border px-2 py-1 text-xs font-medium focus:border-[#164E87] focus:outline-none ${
                                  cardConflictEntries.length > 0
                                    ? 'border-amber-400 bg-amber-50 text-amber-950'
                                    : order.technicianId
                                      ? 'border-slate-300 bg-white text-slate-900'
                                      : 'border-orange-300 bg-orange-50 text-orange-900'
                                }`}
                              >
                                <option value="">Por atribuir</option>
                                {technicians.map((t) => {
                                  const tConflicts = getTechnicianScheduleConflicts(
                                    scheduleNotes,
                                    t.id,
                                    order.scheduledDate,
                                    order.scheduledPeriod
                                  );
                                  return (
                                    <option key={t.id} value={t.id}>
                                      {t.name}
                                      {tConflicts.length > 0
                                        ? ` (Indisp.: ${tConflicts[0].type})`
                                        : ''}
                                    </option>
                                  );
                                })}
                              </select>
                              <span className="tabular-nums text-slate-500">
                                {formatDatePt(order.scheduledDate)}
                              </span>
                              <select
                                aria-label={`Período para ${order.orderNumber}`}
                                value={order.scheduledPeriod}
                                onChange={(e) =>
                                  attemptQuickUpdateOrder({
                                    ...order,
                                    scheduledPeriod: e.target.value as SchedulePeriod,
                                  })
                                }
                                className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:border-[#164E87] focus:outline-none"
                              >
                                {SCHEDULE_PERIODS.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            </div>
                            {extraTechs.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {extraTechs.map((extra) => (
                                  <span
                                    key={extra.id}
                                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-900"
                                  >
                                    + {extra.name}
                                    <button
                                      type="button"
                                      aria-label={`Remover apoio ${extra.name}`}
                                      onClick={() => {
                                        const nextAdditional = (
                                          order.additionalTechnicianIds ?? []
                                        ).filter((id) => id !== extra.id);
                                        onQuickUpdateOrder({
                                          ...order,
                                          additionalTechnicianIds:
                                            nextAdditional.length > 0 ? nextAdditional : undefined,
                                        });
                                      }}
                                      className="rounded hover:bg-blue-200/70 p-0.5 cursor-pointer"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                            {order.technicianId && availableExtraTechs.length > 0 && (
                              <select
                                aria-label={`Adicionar 2º técnico para ${order.orderNumber}`}
                                value=""
                                onChange={(e) => {
                                  const addedId = e.target.value;
                                  if (!addedId) return;
                                  const nextAdditional = [
                                    ...(order.additionalTechnicianIds ?? []),
                                    addedId,
                                  ];
                                  attemptQuickUpdateOrder({
                                    ...order,
                                    additionalTechnicianIds: nextAdditional,
                                    status: order.status === 'Novo' ? 'Agendado' : order.status,
                                  });
                                }}
                                className="min-h-[32px] rounded-md border border-dashed border-slate-300 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-600 focus:border-[#164E87] focus:outline-none"
                              >
                                <option value="">+ Adicionar 2º técnico / apoio...</option>
                                {availableExtraTechs.map((t) => {
                                  const tConflicts = getTechnicianScheduleConflicts(
                                    scheduleNotes,
                                    t.id,
                                    order.scheduledDate,
                                    order.scheduledPeriod
                                  );
                                  return (
                                    <option key={t.id} value={t.id}>
                                      + {t.name}
                                      {tConflicts.length > 0
                                        ? ` (Indisp.: ${tConflicts[0].type})`
                                        : ''}
                                    </option>
                                  );
                                })}
                              </select>
                            )}
                            {cardConflictEntries.map((entry) => (
                              <div
                                key={entry.tech.id}
                                className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                              >
                                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                                Conflito ({entry.tech.name.split(' ')[0]}):{' '}
                                {entry.conflicts[0].type} ({entry.conflicts[0].title})
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <p className="tabular-nums">
                              Técnico:{' '}
                              <span className="font-semibold text-slate-800">
                                {formatOrderTechniciansLabel(order, technicians)}
                              </span>{' '}
                              · {formatDatePt(order.scheduledDate)} ({order.scheduledPeriod})
                            </p>
                            {cardConflictEntries.map((entry) => (
                              <div
                                key={entry.tech.id}
                                className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                              >
                                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                                Conflito ({entry.tech.name.split(' ')[0]}):{' '}
                                {entry.conflicts[0].type} ({entry.conflicts[0].title})
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusLabel status={order.status} />
                        <ServiceTypeLabel serviceType={order.serviceType} />
                        {order.billing && <BillingStatusLabel status={order.billing.status} />}
                        {order.requestedParts && order.requestedParts.length > 0 && (() => {
                          const returnCount = order.requestedParts.filter(
                            (p) => p.status === 'Para Devolver ao Dept. Peças'
                          ).length;
                          const firstReq = order.requestedParts.find(
                            (p) => p.requisitionNumber
                          )?.requisitionNumber;
                          return returnCount > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                              <RotateCcw className="h-3 w-3" />
                              Devolver peça ({returnCount})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-900">
                              <Package className="h-3 w-3" />
                              Peças: {order.requestedParts.length}
                              {firstReq ? ` · ${firstReq}` : ''}
                            </span>
                          );
                        })()}
                      </div>

                      <div
                        className={`pt-2 border-t border-slate-100 grid grid-cols-2 ${
                          order.status !== 'Concluído' && Boolean(order.scheduledDate)
                            ? 'sm:grid-cols-4'
                            : 'sm:grid-cols-3'
                        } gap-2`}
                      >
                        {order.status !== 'Concluído' && Boolean(order.scheduledDate) && (
                          <button
                            type="button"
                            onClick={() => handleOpenCustomerScheduleEmail(order)}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-2 text-xs font-semibold text-[#164E87] hover:bg-blue-50 cursor-pointer"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            Email Cliente
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditOrder(order)}
                          className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </button>
                        {onDuplicateOrder && (
                          <button
                            type="button"
                            onClick={() => onDuplicateOrder(order)}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Duplicar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onViewPdf(order)}
                          className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Folha A4
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenBilling(order)}
                          className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#164E87] px-2 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Faturar
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Controlo de Paginação */}
              {totalPages > 1 && (
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs flex items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    ← Anterior
                  </button>
                  <span className="text-slate-600 tabular-nums">
                    Página <strong>{safeCurrentPage}</strong> de <strong>{totalPages}</strong>
                  </span>
                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    Seguinte →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : activeTab === 'schedule' ? (
        <TeamScheduleBoard
          orders={orders}
          technicians={technicians}
          scheduleNotes={scheduleNotes}
          onSelectOrder={onEditOrder}
          onScheduleOrder={onQuickUpdateOrder}
          onBatchScheduleOrders={onBatchScheduleOrders}
          onCreateUnscheduled={onCreateNew}
          onSaveScheduleNotes={onSaveScheduleNotes}
          onDeleteScheduleNote={onDeleteScheduleNote}
          onCreateForSlot={(technicianId, scheduledDate, scheduledPeriod) => {
            if (onCreateForSlot) {
              onCreateForSlot(technicianId, scheduledDate, scheduledPeriod);
            } else {
              onCreateNew();
            }
          }}
        />
      ) : activeTab === 'parts' ? (
        <PartsDepartmentTab
          orders={orders}
          technicians={technicians}
          partsDepartmentEmail={partsDepartmentEmail}
          onSavePartsDepartmentEmail={onSavePartsDepartmentEmail}
          onPartsEmailReady={onPartsEmailReady}
          onUpdateOrder={(updated) => onQuickUpdateOrder?.(updated)}
          onEditOrder={onEditOrder}
          onNotifyToast={onNotifyToast}
        />
      ) : activeTab === 'billing' ? (
        /* Vista de Faturação de Serviços */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Faturação, Preçário Base e Exportação
              </h2>
              <p className="text-xs text-slate-500">
                Configure tarifas padrão ou exporte todas as folhas de faturação para Excel / Contabilidade.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {onOpenCatalogModal && (
                <button
                  type="button"
                  onClick={onOpenCatalogModal}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Preçário Base
                </button>
              )}
              <button
                type="button"
                onClick={() => downloadBillingCsv(orders, technicians)}
                disabled={billingStats.createdCount === 0}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar CSV Contabilidade
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Folhas Técnicas Por Faturar</p>
              <p className="mt-1.5 text-2xl font-bold text-orange-700 tabular-nums">
                {billingStats.pendingToCreate}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Folhas de Faturação Criadas</p>
              <p className="mt-1.5 text-2xl font-bold text-[#164E87] tabular-nums">
                {billingStats.createdCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Total Apurado (c/ IVA)</p>
              <p className="mt-1.5 text-2xl font-bold font-mono text-emerald-800 tabular-nums">
                {formatCurrencyEur(billingStats.totalAmount)}
              </p>
            </div>
          </div>

          {billingEligibleOrders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs">
              <p className="text-sm font-semibold text-slate-900">
                Ainda não existem folhas de serviço preenchidas pelos técnicos.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Assim que o técnico preencher a folha de serviço, a ordem fica disponível aqui para
                gerar a Folha de Faturação.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">OT / Folha Faturação</th>
                      <th className="py-3 px-4">Cliente / Entidade</th>
                      <th className="py-3 px-4">Serviço Técnico</th>
                      <th className="py-3 px-4">Estado Faturação</th>
                      <th className="py-3 px-4 text-right">Total (c/ IVA)</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {billingEligibleOrders.map((order) => {
                      const billingTotal = order.billing
                        ? computeBillingTotals(order.billing.lines).grandTotal
                        : null;

                      return (
                        <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 align-top">
                            <div className="font-mono font-semibold text-slate-900 tabular-nums">
                              {order.billing ? order.billing.billingNumber : 'Por emitir'}
                            </div>
                            <div className="font-mono text-xs text-slate-500 mt-0.5 tabular-nums">
                              {order.orderNumber} · {order.processRef}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 align-top">
                            <div className="font-semibold text-slate-900">
                              {order.billing?.billToName || order.customer.name}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {order.billing?.billToNif
                                ? `NIF: ${order.billing.billToNif}`
                                : order.customer.city}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 align-top">
                            <div className="text-xs font-semibold text-slate-900">
                              {order.report?.workCategory || order.serviceType}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              Téc.: {formatOrderTechniciansLabel(order, technicians)} ·{' '}
                              {order.report?.actionDurationHours
                                ? `${order.report.actionDurationHours} h.min`
                                : '—'}{' '}
                              · {order.report?.distanceKm ?? 0} km
                            </div>
                          </td>
                          <td className="py-3.5 px-4 align-top">
                            {order.billing ? (
                              <BillingStatusLabel status={order.billing.status} />
                            ) : (
                              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
                                Por Faturar
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 align-top text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {billingTotal !== null ? formatCurrencyEur(billingTotal) : '—'}
                          </td>
                          <td className="py-3.5 px-4 align-top text-right">
                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => onOpenBilling(order)}
                                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-[#164E87] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                {order.billing ? 'Editar Faturação' : 'Gerar Folha Faturação'}
                              </button>
                              {order.billing && (
                                <button
                                  type="button"
                                  onClick={() => onViewBillingPdf(order)}
                                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100 cursor-pointer"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  Faturação A4
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === 'reports' ? (
        <ReportsAndFgasTab orders={orders} technicians={technicians} onEditOrder={onEditOrder} />
      ) : (
        /* Vista da Equipa Técnica */
        <div className="space-y-5">
          {/* Direção Técnica / Gestores */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Gestores / Direção Técnica Save21 ({managers.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Adicione, edite ou remova gestores com acesso de gestão, agendamento e faturação.
                </p>
              </div>
              <button
                type="button"
                onClick={onCreateManager}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#164E87] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] shadow-xs cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar Gestor
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {managers.map((manager) => {
                const isSelf = manager.id === currentManagerId;
                return (
                  <div
                    key={manager.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-slate-900 truncate">{manager.name}</p>
                        {isSelf && (
                          <span className="rounded border border-[#164E87]/25 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#164E87]">
                            Sessão atual
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 truncate mt-0.5">{manager.roleTitle}</p>
                      <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                        {manager.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEditManager(manager)}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Gira os dados de contacto, certificação F-Gas e assinatura digital dos técnicos de AVAC Save21.
            </p>
            <button
              type="button"
              onClick={onCreateTechnician}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#164E87] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123F6D] shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Adicionar Técnico
            </button>
          </div>

          {technicians.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-2">
              <p className="text-sm font-semibold text-slate-900">
                Ainda não existem técnicos registados na equipa.
              </p>
              <p className="text-xs text-slate-500">
                Clique em «Adicionar Técnico» acima para começar a registar os técnicos reais da Save21.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {technicians.map((tech) => {
              const techOrders = orders.filter((o) => isTechnicianAssignedToOrder(o, tech.id));
              const activeCount = techOrders.filter((o) => o.status !== 'Concluído').length;
              const doneCount = techOrders.filter((o) => o.status === 'Concluído').length;

              return (
                <div
                  key={tech.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{tech.name}</h3>
                        <p className="text-xs font-medium text-[#164E87] mt-0.5">Técnico de AVAC</p>
                      </div>
                      <span className="font-mono text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                        {tech.certNumber}
                      </span>
                    </div>
                    <p className="mt-2 text-xs font-mono text-slate-600 tabular-nums">
                      Tel: {tech.phone}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 truncate">
                      Conta: <span className="font-mono text-slate-700">{tech.email || '—'}</span> ·{' '}
                      PIN: <span className="font-mono font-semibold text-slate-900">{tech.pin || '—'}</span>
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 tabular-nums">
                      Ativas: <strong className="text-slate-900">{activeCount}</strong> · Concluídas:{' '}
                      <strong className="text-emerald-700">{doneCount}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEditTechnician(tech)}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTechFilter(tech.id);
                          setActiveTab('orders');
                        }}
                        className="min-h-[34px] inline-flex items-center rounded-lg px-2 py-1 font-semibold text-[#164E87] hover:bg-blue-50 cursor-pointer"
                      >
                        Ver OTs
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </div>
      )}

      {pendingQuickConflict && onQuickUpdateOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-conflict-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="rounded-lg bg-amber-100 p-2 text-amber-800 shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="quick-conflict-title" className="text-sm font-bold text-slate-900">
                    Técnico Indisponível na Agenda
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {pendingQuickConflict.conflictEntries.map((e) => e.tech.name).join(' + ')} ·{' '}
                    {formatDatePt(pendingQuickConflict.nextOrder.scheduledDate)} (
                    {pendingQuickConflict.nextOrder.scheduledPeriod})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingQuickConflict(null)}
                aria-label="Fechar aviso"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-1.5">
              {pendingQuickConflict.conflictEntries.map((entry) =>
                entry.conflicts.map((c) => (
                  <p key={`${entry.tech.id}-${c.id}`}>
                    <span className="font-bold">{entry.tech.name}</span> —{' '}
                    <span className="font-bold">{c.type}</span> ({c.period}):{' '}
                    <span className="font-medium">{c.title}</span>
                    {c.notes ? ` — ${c.notes}` : ''}
                  </p>
                ))
              )}
            </div>

            <p className="text-xs text-slate-600">
              Tem a certeza que pretende atribuir a OT{' '}
              <span className="font-mono font-bold">
                {pendingQuickConflict.nextOrder.orderNumber}
              </span>{' '}
              apesar da indisponibilidade registada?
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingQuickConflict(null)}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const confirmed = pendingQuickConflict.nextOrder;
                  setPendingQuickConflict(null);
                  onQuickUpdateOrder(confirmed);
                }}
                className="min-h-[38px] rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Confirmar Mesmo Assim
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
