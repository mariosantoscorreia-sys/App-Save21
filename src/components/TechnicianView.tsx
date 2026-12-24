import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Calendar,
  CalendarDays,
  Check,
  CheckCheck,
  ClipboardList,
  FileText,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  Package,
  PenTool,
  Phone,
  Play,
  RotateCcw,
  Search,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { createEmptyReport } from '../data/defaults';
import {
  RequestedPartStatus,
  Technician,
  TechnicianNotification,
  TechnicianScheduleNote,
  WorkOrder,
} from '../types';
import {
  buildCustomerOnWayMessage,
  buildCustomerSmsUrl,
  buildCustomerWhatsAppUrl,
  buildGoogleMapsUrl,
  buildWazeUrl,
  cleanTelHref,
  formatDatePt,
  getCurrentTimeHHMM,
} from '../utils/formatters';
import {
  formatRelativeTimePt,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../utils/notifications';
import { getOrderTechnicians, isTechnicianAssignedToOrder } from '../utils/technicians';
import { getRequestedPartStatusStyle } from './PartsDepartmentTab';
import { SignaturePad } from './SignaturePad';
import { PriorityLabel, ServiceTypeLabel, StatusLabel } from './StatusBadge';
import { TechnicianPersonalSchedule } from './TechnicianPersonalSchedule';

interface TechnicianViewProps {
  orders: WorkOrder[];
  technicians: Technician[];
  activeTechnicianId: string;
  canSwitchTechnician?: boolean;
  notifications: TechnicianNotification[];
  scheduleNotes?: TechnicianScheduleNote[];
  isNotificationPanelOpen: boolean;
  onToggleNotificationPanel: () => void;
  onMarkNotificationRead: (notificationId: string) => void;
  onMarkAllNotificationsRead: (technicianId: string) => void;
  onNotifyToast: (msg: string) => void;
  onChangeTechnician: (techId: string) => void;
  onUpdateTechnician: (technician: Technician) => void;
  onStartIntervention: (updatedOrder: WorkOrder) => void;
  onQuickUpdateOrder?: (updatedOrder: WorkOrder) => void;
  onOpenReport: (order: WorkOrder) => void;
  onViewPdf: (order: WorkOrder) => void;
  onSaveScheduleNote?: (note: TechnicianScheduleNote) => void;
  onDeleteScheduleNote?: (noteId: string) => void;
}

export const TechnicianView: React.FC<TechnicianViewProps> = ({
  orders,
  technicians,
  activeTechnicianId,
  canSwitchTechnician = true,
  notifications,
  scheduleNotes = [],
  isNotificationPanelOpen,
  onToggleNotificationPanel,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onNotifyToast,
  onChangeTechnician,
  onUpdateTechnician,
  onStartIntervention,
  onQuickUpdateOrder,
  onOpenReport,
  onViewPdf,
  onSaveScheduleNote,
  onDeleteScheduleNote,
}) => {
  const [viewMode, setViewMode] = useState<'lista' | 'agenda'>('lista');
  const [filterMode, setFilterMode] = useState<'ativas' | 'hoje' | 'concluidas' | 'todas'>('ativas');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditingSignature, setIsEditingSignature] = useState(false);
  const [draftSignature, setDraftSignature] = useState<string | undefined>(undefined);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | 'unsupported'>(
    () => getBrowserNotificationPermission()
  );

  const activeTechnician = technicians.find((t) => t.id === activeTechnicianId) ?? technicians[0];

  const myNotifications = useMemo(
    () => notifications.filter((n) => n.technicianId === activeTechnicianId),
    [notifications, activeTechnicianId]
  );

  const unreadNotifications = useMemo(
    () => myNotifications.filter((n) => !n.read),
    [myNotifications]
  );

  const unreadOrderIds = useMemo(
    () => new Set(unreadNotifications.map((n) => n.orderId)),
    [unreadNotifications]
  );

  const handleRequestBrowserAlerts = async () => {
    const result = await requestBrowserNotificationPermission();
    setBrowserPermission(result);
    if (result === 'granted') {
      onNotifyToast('Notificações do dispositivo ativadas para novas OTs.');
    } else if (result === 'denied') {
      onNotifyToast('Permissão bloqueada pelo navegador. Verifique as definições do site.');
    }
  };

  const handleOpenSignatureEditor = () => {
    setDraftSignature(activeTechnician.signatureDataUrl);
    setIsEditingSignature(true);
  };

  const handleSaveProfileSignature = () => {
    onUpdateTechnician({
      ...activeTechnician,
      signatureDataUrl: draftSignature,
    });
    setIsEditingSignature(false);
  };

  const todayIso = new Date().toISOString().split('T')[0];

  const allTechOrders = useMemo(
    () => orders.filter((o) => isTechnicianAssignedToOrder(o, activeTechnicianId)),
    [orders, activeTechnicianId]
  );

  const filterCounts = useMemo(
    () => ({
      ativas: allTechOrders.filter((o) => o.status !== 'Concluído').length,
      hoje: allTechOrders.filter(
        (o) => o.status !== 'Concluído' && o.scheduledDate === todayIso
      ).length,
      concluidas: allTechOrders.filter((o) => o.status === 'Concluído').length,
      todas: allTechOrders.length,
    }),
    [allTechOrders, todayIso]
  );

  const myOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const periodRank: Record<string, number> = {
      Manhã: 0,
      'Manhã/Tarde': 1,
      Tarde: 2,
    };

    return allTechOrders
      .filter((o) => {
        if (filterMode === 'ativas') return o.status !== 'Concluído';
        if (filterMode === 'hoje') return o.status !== 'Concluído' && o.scheduledDate === todayIso;
        if (filterMode === 'concluidas') return o.status === 'Concluído';
        return true;
      })
      .filter((o) => {
        if (!q) return true;
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          o.processRef.toLowerCase().includes(q) ||
          o.customer.name.toLowerCase().includes(q) ||
          o.customer.city.toLowerCase().includes(q) ||
          o.equipment.serialNumber.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status !== 'Concluído' && b.status !== 'Concluído') {
          if (a.priority === 'Urgente' && b.priority !== 'Urgente') return -1;
          if (b.priority === 'Urgente' && a.priority !== 'Urgente') return 1;
        }
        const dateDiff = (a.scheduledDate || '').localeCompare(b.scheduledDate || '');
        if (dateDiff !== 0) return dateDiff;
        return (periodRank[a.scheduledPeriod] ?? 9) - (periodRank[b.scheduledPeriod] ?? 9);
      });
  }, [allTechOrders, filterMode, searchQuery, todayIso]);

  const handleStartClick = (order: WorkOrder) => {
    const nowTime = getCurrentTimeHHMM();
    const existingReport = order.report ?? createEmptyReport(order);
    const updated: WorkOrder = {
      ...order,
      status: 'Em Diagnóstico',
      report: {
        ...existingReport,
        startedAt: existingReport.startedAt ?? new Date().toISOString(),
        arrivalTime: existingReport.arrivalTime || nowTime,
      },
    };
    onStartIntervention(updated);
  };

  if (!activeTechnician) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-2">
          <h1 className="text-lg font-bold text-slate-900">
            Ainda não existem técnicos registados
          </h1>
          <p className="text-xs text-slate-600">
            Aceda com perfil de Gestor e adicione os técnicos da equipa em «Equipa Técnica».
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 sm:py-6 space-y-5">
      {/* Cabeçalho Móvel / Desktop do Técnico */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            As Minhas Assistências
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {activeTechnician.name} · Técnico de AVAC ·{' '}
            <span className="font-mono text-xs">{activeTechnician.certNumber}</span>
          </p>
        </div>

        {/* Seletor rápido de técnico apenas no modo de demonstração */}
        {canSwitchTechnician ? (
          <div className="w-full md:w-72">
            <label
              htmlFor="active-tech-select"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Técnico com sessão iniciada (Demo)
            </label>
            <select
              id="active-tech-select"
              value={activeTechnicianId}
              onChange={(e) => {
                setIsEditingSignature(false);
                onChangeTechnician(e.target.value);
              }}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            >
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.name} — Técnico de AVAC
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-600 shadow-xs">
            Conta pessoal: <strong className="text-slate-900">{activeTechnician.email || activeTechnician.name}</strong>
          </div>
        )}
      </div>

      {/* Cartão da Assinatura Guardada no Perfil do Técnico */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-12 w-28 shrink-0 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden px-1">
              {activeTechnician.signatureDataUrl ? (
                <img
                  src={activeTechnician.signatureDataUrl}
                  alt={`Assinatura de ${activeTechnician.name}`}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-[11px] text-slate-400">Sem assinatura</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900">
                Assinatura Téc. Save21 (Perfil de {activeTechnician.name})
              </p>
              <p className="text-xs text-slate-500">
                {activeTechnician.signatureDataUrl
                  ? 'Assinatura guardada no perfil · aplicada automaticamente em cada folha de serviço.'
                  : 'Desenhe a sua assinatura para pré-assinar automaticamente as folhas de serviço.'}
              </p>
            </div>
          </div>

          {!isEditingSignature && (
            <button
              type="button"
              onClick={handleOpenSignatureEditor}
              className="min-h-[42px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <PenTool className="h-3.5 w-3.5 text-[#164E87]" />
              {activeTechnician.signatureDataUrl ? 'Alterar Assinatura' : 'Configurar Assinatura'}
            </button>
          )}
        </div>

        {isEditingSignature && (
          <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
            <SignaturePad
              key={activeTechnician.id}
              value={draftSignature}
              onChange={setDraftSignature}
              caption="Assinatura guardada no perfil do técnico e aplicada nas folhas de serviço"
              compact
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditingSignature(false)}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveProfileSignature}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                Guardar Assinatura no Perfil
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Centro de Notificações do Técnico */}
      {(unreadNotifications.length > 0 || isNotificationPanelOpen) && (
        <section
          aria-label="Notificações de Ordens de Trabalho"
          className="rounded-2xl border border-blue-200 bg-blue-50/80 p-4 shadow-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#164E87] shrink-0" />
              <h2 className="text-sm font-bold text-[#164E87]">
                Notificações de Serviço ({unreadNotifications.length} por ler)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {browserPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleRequestBrowserAlerts}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-50 cursor-pointer"
                >
                  <Bell className="h-3.5 w-3.5" />
                  Ativar Alertas no Dispositivo
                </button>
              )}
              {browserPermission === 'granted' && (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800">
                  <Check className="h-3 w-3" />
                  Alertas do Dispositivo Ativos
                </span>
              )}
              {unreadNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => onMarkAllNotificationsRead(activeTechnicianId)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Marcar todas como lidas
                </button>
              )}
              {isNotificationPanelOpen && (
                <button
                  type="button"
                  onClick={onToggleNotificationPanel}
                  aria-label="Fechar painel de notificações"
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {myNotifications.length === 0 ? (
            <p className="text-xs text-slate-600">
              Sem notificações recentes para {activeTechnician.name}.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
              {(isNotificationPanelOpen ? myNotifications : unreadNotifications).map((notif) => {
                const targetOrder = orders.find((o) => o.id === notif.orderId);
                return (
                  <div
                    key={notif.id}
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      notif.read
                        ? 'border-slate-200 bg-white/80 text-slate-600'
                        : 'border-blue-200 bg-white text-slate-900'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            notif.kind === 'urgente'
                              ? 'bg-red-100 text-red-800'
                              : notif.kind === 'reagendada'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-900'
                          }`}
                        >
                          {notif.kind === 'nova_ot'
                            ? 'Nova OT'
                            : notif.kind === 'reatribuida'
                              ? 'Reatribuída'
                              : notif.kind === 'reagendada'
                                ? 'Reagendada'
                                : 'Urgente'}
                        </span>
                        <p className="text-xs font-bold truncate">{notif.title}</p>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          · {formatRelativeTimePt(notif.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 truncate">{notif.message}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!notif.read && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead(notif.id)}
                          className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Marcar Lida
                        </button>
                      )}
                      {targetOrder && (
                        <button
                          type="button"
                          onClick={() => {
                            onMarkNotificationRead(notif.id);
                            if (
                              targetOrder.status === 'Novo' ||
                              targetOrder.status === 'Agendado'
                            ) {
                              handleStartClick(targetOrder);
                            } else {
                              onOpenReport(targetOrder);
                            }
                          }}
                          className="min-h-[34px] rounded-lg bg-[#164E87] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                        >
                          {targetOrder.status === 'Novo' || targetOrder.status === 'Agendado'
                            ? 'Iniciar'
                            : 'Abrir Folha'}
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

      {/* Alternador Lista de OTs / Minha Agenda */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex w-full sm:w-auto items-center gap-1 rounded-xl bg-slate-200/80 p-1"
          role="tablist"
          aria-label="Vista do Técnico"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'lista'}
            onClick={() => setViewMode('lista')}
            className={`flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'lista'
                ? 'bg-white text-[#164E87] shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Lista de OTs ({filterCounts.ativas})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'agenda'}
            onClick={() => setViewMode('agenda')}
            className={`flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'agenda'
                ? 'bg-white text-[#164E87] shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Minha Agenda
          </button>
        </div>
      </div>

      {viewMode === 'agenda' ? (
        <TechnicianPersonalSchedule
          technicianId={activeTechnicianId}
          technicianName={activeTechnician.name}
          technicians={technicians}
          orders={orders}
          scheduleNotes={scheduleNotes}
          onStartIntervention={handleStartClick}
          onOpenReport={onOpenReport}
          onViewPdf={onViewPdf}
          onSaveScheduleNote={(note) => onSaveScheduleNote?.(note)}
          onDeleteScheduleNote={(noteId) => onDeleteScheduleNote?.(noteId)}
        />
      ) : (
        <>
          {/* Filtros segmentados + Pesquisa Rápida */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex w-full sm:w-auto items-center gap-1 rounded-xl bg-slate-200/80 p-1 overflow-x-auto">
              {(
                [
                  { key: 'ativas', label: `Por Concluir (${filterCounts.ativas})` },
                  { key: 'hoje', label: `Hoje (${filterCounts.hoje})` },
                  { key: 'concluidas', label: `Concluídas (${filterCounts.concluidas})` },
                  { key: 'todas', label: `Todas (${filterCounts.todas})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterMode(tab.key)}
                  className={`flex-1 sm:flex-initial min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    filterMode === tab.key
                      ? 'bg-white text-[#164E87] shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar OT, cliente ou local..."
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>
          </div>

          {/* Lista de OTs do Técnico */}
          {myOrders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <p className="text-sm font-semibold text-slate-900">
            Sem assistências atribuídas neste separador para {activeTechnician.name}.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Altere o filtro acima ou selecione outro técnico na equipa Save21.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {myOrders.map((order) => {
            const isStarted =
              order.status === 'Em Diagnóstico' ||
              order.status === 'Aguarda Peça' ||
              order.status === 'Concluído';
            const hasUnreadNotif = unreadOrderIds.has(order.id);
            const leftAccent =
              order.priority === 'Urgente' && order.status !== 'Concluído'
                ? 'border-l-4 border-l-red-500'
                : order.status === 'Concluído'
                  ? 'border-l-4 border-l-emerald-500'
                  : order.status === 'Aguarda Peça'
                    ? 'border-l-4 border-l-orange-500'
                    : order.status === 'Em Diagnóstico'
                      ? 'border-l-4 border-l-[#164E87]'
                      : order.status === 'Agendado'
                        ? 'border-l-4 border-l-indigo-500'
                        : 'border-l-4 border-l-sky-500';

            return (
              <article
                key={order.id}
                className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4 ${leftAccent} ${
                  hasUnreadNotif
                    ? 'border-blue-300 ring-1 ring-blue-100'
                    : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  {/* Topo do cartão */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono text-slate-500 tabular-nums flex-wrap">
                        <span className="font-semibold text-slate-800">{order.orderNumber}</span>
                        <span aria-hidden="true">·</span>
                        <span>{order.processRef}</span>
                        {hasUnreadNotif && (
                          <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-1.5 py-0.5 font-sans text-[10px] font-bold uppercase text-blue-900">
                            Nova
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1 text-base font-bold text-slate-900">
                        {order.customer.name}
                      </h2>
                    </div>
                    <PriorityLabel priority={order.priority} />
                  </div>

                  {/* Etiquetas semânticas */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusLabel status={order.status} />
                    <ServiceTypeLabel serviceType={order.serviceType} />
                  </div>

                  {/* Equipamento e Agendamento */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center gap-2 text-slate-900 font-semibold">
                      <Wrench className="h-3.5 w-3.5 text-[#164E87] shrink-0" />
                      <span>
                        {order.equipment.brand} · {order.equipment.type}
                      </span>
                    </div>
                    <p className="text-slate-600 font-mono">
                      Mod.: {order.equipment.outdoorModel || order.equipment.indoorModel || '—'} ·
                      S/N: {order.equipment.serialNumber || 'Por confirmar'}
                    </p>
                    <p className="text-slate-700 pt-1">
                      <span className="font-semibold">Avaria:</span> {order.reportedFault}
                      {order.reportedErrorCode && (
                        <span className="ml-1.5 font-mono font-semibold text-red-700">
                          [Erro: {order.reportedErrorCode}]
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Peças Requisitadas / A Levar ou Devolver */}
                  {order.requestedParts && order.requestedParts.length > 0 && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#164E87]">
                          <Package className="h-3.5 w-3.5 shrink-0" />
                          Peças Requisitadas ({order.requestedParts.length})
                        </span>
                      </div>
                      <div className="space-y-2">
                        {order.requestedParts.map((part) => {
                          const canPickup = part.status === 'Pronta para Levantamento';
                          const canDecide =
                            part.status === 'Pronta para Levantamento' ||
                            part.status === 'Entregue ao Técnico';
                          const updatePart = (status: RequestedPartStatus) => {
                            if (!onQuickUpdateOrder) return;
                            const now = new Date().toISOString();
                            onQuickUpdateOrder({
                              ...order,
                              requestedParts: (order.requestedParts ?? []).map((p) =>
                                p.id === part.id
                                  ? {
                                      ...p,
                                      status,
                                      updatedAt: now,
                                    }
                                  : p
                              ),
                            });
                          };

                          return (
                            <div
                              key={part.id}
                              className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2 flex-wrap">
                                <div>
                                  <span className="font-semibold text-slate-900">
                                    {part.description}
                                  </span>{' '}
                                  <span className="font-mono text-slate-600">
                                    × {part.quantity}
                                  </span>
                                  <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                                    {part.requisitionNumber
                                      ? `Req.: ${part.requisitionNumber}`
                                      : 'Sem nº req.'}
                                    {part.manufacturerRef ? ` · Ref.: ${part.manufacturerRef}` : ''}
                                  </div>
                                </div>
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${getRequestedPartStatusStyle(
                                    part.status
                                  )}`}
                                >
                                  {part.status}
                                </span>
                              </div>

                              {part.notes && (
                                <p className="text-[11px] text-slate-600">Obs.: {part.notes}</p>
                              )}

                              {part.status === 'Para Devolver ao Dept. Peças' && (
                                <p className="text-[11px] font-semibold text-amber-900 flex items-center gap-1">
                                  <RotateCcw className="h-3 w-3 shrink-0" />
                                  Entregar no Departamento de Peças
                                </p>
                              )}

                              {onQuickUpdateOrder && (canPickup || canDecide) && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  {canPickup && (
                                    <button
                                      type="button"
                                      onClick={() => updatePart('Entregue ao Técnico')}
                                      className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#164E87] hover:bg-blue-100 cursor-pointer"
                                    >
                                      <Check className="h-3 w-3" />
                                      Confirmar Levantamento
                                    </button>
                                  )}
                                  {canDecide && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => updatePart('Aplicada na OT')}
                                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                                      >
                                        <Check className="h-3 w-3" />
                                        Aplicada
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => updatePart('Para Devolver ao Dept. Peças')}
                                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
                                      >
                                        <RotateCcw className="h-3 w-3" />
                                        Devolver (Não Necessária)
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Morada e Horário */}
                  <div className="text-xs text-slate-600 space-y-1">
                    <p className="flex items-start gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" />
                      <span>
                        {order.customer.address}, {order.customer.postalCode} {order.customer.city}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5 tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span>
                        {order.scheduledDate ? (
                          <>
                            Agendado:{' '}
                            <strong className="text-slate-800">
                              {formatDatePt(order.scheduledDate)}
                            </strong>{' '}
                            · {order.scheduledPeriod}
                          </>
                        ) : (
                          <strong className="text-sky-900">Por agendar</strong>
                        )}
                        {order.report?.arrivalTime && (
                          <span className="ml-2 font-mono text-[#164E87]">
                            (Chegada: {order.report.arrivalTime})
                          </span>
                        )}
                      </span>
                    </p>
                    {(() => {
                      const companions = getOrderTechnicians(order, technicians).filter(
                        (t) => t.id !== activeTechnicianId
                      );
                      if (companions.length === 0) return null;
                      return (
                        <p className="flex items-center gap-1.5 text-[#164E87] font-medium">
                          <Users className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Equipa em Obra:{' '}
                            <strong className="font-semibold">
                              {companions.map((c) => c.name).join(', ')}
                            </strong>
                          </span>
                        </p>
                      );
                    })()}
                    {order.createdBy && (
                      <p className="flex items-center gap-1.5 text-slate-500">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span>
                          Criada por:{' '}
                          <strong className="font-medium text-slate-700">
                            {order.createdBy}
                          </strong>
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Ações Rápidas de Terreno (Touch >= 44px) */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={cleanTelHref(order.customer.phone)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Phone className="h-4 w-4 text-[#164E87] shrink-0" />
                      Ligar
                    </a>

                    <a
                      href={buildGoogleMapsUrl(order.customer)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <MapPin className="h-4 w-4 text-[#164E87] shrink-0" />
                      Maps
                    </a>

                    <a
                      href={buildWazeUrl(order.customer)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Navigation className="h-4 w-4 text-[#164E87] shrink-0" />
                      Waze
                    </a>
                  </div>

                  {order.status !== 'Concluído' && (() => {
                    const onWayMsg = buildCustomerOnWayMessage(
                      order.orderNumber,
                      order.customer.siteContact || order.customer.name,
                      activeTechnician.name
                    );
                    return (
                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={buildCustomerWhatsAppUrl(order.customer.phone, onWayMsg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                          A caminho (WhatsApp)
                        </a>
                        <a
                          href={buildCustomerSmsUrl(order.customer.phone, onWayMsg)}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-[#164E87] hover:bg-blue-100"
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                          A caminho (SMS)
                        </a>
                      </div>
                    );
                  })()}

                  {order.status === 'Concluído' ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenReport(order)}
                        className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        <ClipboardList className="h-4 w-4" />
                        Editar Relatório
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewPdf(order)}
                        className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <FileText className="h-4 w-4" />
                        Folha A4 (PDF)
                      </button>
                    </div>
                  ) : !isStarted ? (
                    <button
                      type="button"
                      onClick={() => handleStartClick(order)}
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#164E87] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123F6D] transition-colors cursor-pointer"
                    >
                      <Play className="h-4 w-4" />
                      Iniciar Intervenção (Registar Chegada)
                    </button>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenReport(order)}
                        className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#164E87] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123F6D] transition-colors cursor-pointer"
                      >
                        <ClipboardList className="h-4 w-4" />
                        Preencher Folha de Serviço
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewPdf(order)}
                        className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 cursor-pointer"
                      >
                        <FileText className="h-4 w-4" />
                        Pré-visualizar A4
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
};
