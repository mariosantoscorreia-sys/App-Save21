import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CloudOff, LogOut, RefreshCw, Wifi } from 'lucide-react';
import { BillingSheetA4 } from './components/BillingSheetA4';
import { BillingSheetEditor } from './components/BillingSheetEditor';
import { LoginView } from './components/LoginView';
import { ManagerDashboard } from './components/ManagerDashboard';
import { ManagerFormModal } from './components/ManagerFormModal';
import { ManagerPinModal } from './components/ManagerPinModal';
import { PricingCatalogModal } from './components/PricingCatalogModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Save21Logo } from './components/Save21Logo';
import { ServiceSheetA4 } from './components/ServiceSheetA4';
import { TechnicianFormModal } from './components/TechnicianFormModal';
import { TechnicianReportForm } from './components/TechnicianReportForm';
import { TechnicianView } from './components/TechnicianView';
import { WorkOrderFormModal } from './components/WorkOrderFormModal';
import { DEFAULT_MANAGERS } from './data/defaults';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  CLIENT_ID,
  getAuthToken,
  serverApi,
  ServerEvent,
  setAuthToken,
  setUnauthorizedHandler,
} from './services/api';
import { offlineQueue } from './services/offlineQueue';
import {
  catalogRepository,
  managerRepository,
  notificationRepository,
  scheduleNoteRepository,
  sessionRepository,
  technicianRepository,
  workOrderRepository,
} from './services/storage';
import {
  AuthSession,
  NotificationKind,
  PricingCatalog,
  PublicManagerProfile,
  SchedulePeriod,
  Technician,
  TechnicianNotification,
  TechnicianScheduleNote,
  WorkOrder,
} from './types';
import { CustomerScheduleEmailPayload, PartsEmailPayload } from './utils/exports';
import {
  buildTechAssignmentMessage,
  createConflictNotificationForOrder,
  createNotificationForOrder,
  sendBrowserNotification,
} from './utils/notifications';
import {
  getTechnicianScheduleConflicts,
  isUnavailabilityNote,
  periodsOverlap,
} from './utils/scheduleConflicts';
import { formatCustomerZoneAndCity } from './utils/scheduling';
import {
  getOrderTechnicianIds,
  getOrderTechnicians,
  isTechnicianAssignedToOrder,
  stripTechnicianFromOrder,
} from './utils/technicians';

export default function App() {
  const isOnline = useOnlineStatus();
  const [technicians, setTechnicians] = useState<Technician[]>(() =>
    technicianRepository.getAll()
  );
  const [managers, setManagers] = useState<PublicManagerProfile[]>(() =>
    managerRepository.getAll()
  );
  const [session, setSession] = useState<AuthSession | null>(() => {
    sessionRepository.clear();
    return null;
  });
  const [managerPreviewTechId, setManagerPreviewTechId] = useState<string | null>(null);
  const [demoEnabled, setDemoEnabled] = useState<boolean>(false);
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [notifications, setNotifications] = useState<TechnicianNotification[]>([]);
  const [scheduleNotes, setScheduleNotes] = useState<TechnicianScheduleNote[]>([]);
  const [catalog, setCatalog] = useState<PricingCatalog>(() => catalogRepository.get());
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => offlineQueue.count());

  // Modais e sub-vistas
  const [editingOrder, setEditingOrder] = useState<WorkOrder | undefined>(undefined);
  const [duplicateFromOrder, setDuplicateFromOrder] = useState<WorkOrder | undefined>(undefined);
  const [presetSlot, setPresetSlot] = useState<
    | {
        technicianId?: string;
        scheduledDate?: string;
        scheduledPeriod?: SchedulePeriod;
      }
    | undefined
  >(undefined);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingTechnician, setEditingTechnician] = useState<Technician | undefined>(undefined);
  const [isTechModalOpen, setIsTechModalOpen] = useState(false);
  const [editingManager, setEditingManager] = useState<PublicManagerProfile | undefined>(undefined);
  const [isManagerModalOpen, setIsManagerModalOpen] = useState(false);
  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
  const [isManagerPinModalOpen, setIsManagerPinModalOpen] = useState(false);
  const [activeReportOrderId, setActiveReportOrderId] = useState<string | null>(null);
  const [pdfOrderId, setPdfOrderId] = useState<string | null>(null);
  const [activeBillingOrderId, setActiveBillingOrderId] = useState<string | null>(null);
  const [billingPdfOrderId, setBillingPdfOrderId] = useState<string | null>(null);
  const [isTechNotifOpen, setIsTechNotifOpen] = useState(false);
  const [isManagerNotifOpen, setIsManagerNotifOpen] = useState(false);
  const [lastAssignmentNotice, setLastAssignmentNotice] = useState<{
    order: WorkOrder;
    technician: Technician;
    additionalTechnicians?: Technician[];
  } | null>(null);
  const [lastPartsEmailPayload, setLastPartsEmailPayload] = useState<PartsEmailPayload | null>(
    null
  );
  const [lastCustomerEmailPayload, setLastCustomerEmailPayload] =
    useState<CustomerScheduleEmailPayload | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const sessionRef = useRef<AuthSession | null>(session);
  sessionRef.current = session;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const isAuthenticated = Boolean(session && getAuthToken());

  const syncFromServer = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const synced = await serverApi.flushOfflineQueue();
      setPendingSyncCount(offlineQueue.count());
      if (synced > 0) {
        showToast(`${synced} alteração(ões) pendente(s) sincronizadas com o servidor.`);
      }

      const state = await serverApi.getState();
      if (Array.isArray(state.technicians)) {
        technicianRepository.saveAll(state.technicians);
        setTechnicians(state.technicians);
      }
      if (Array.isArray(state.managers) && state.managers.length > 0) {
        managerRepository.saveAll(state.managers);
        setManagers(state.managers);
      }
      if (Array.isArray(state.orders)) {
        workOrderRepository.saveAll(state.orders);
        setOrders(state.orders);
      }
      if (Array.isArray(state.notifications)) {
        notificationRepository.saveAll(state.notifications);
        setNotifications(state.notifications);
      }
      if (Array.isArray(state.scheduleNotes)) {
        scheduleNoteRepository.saveAll(state.scheduleNotes);
        setScheduleNotes(state.scheduleNotes);
      }
      if (state.catalog) {
        catalogRepository.save(state.catalog);
        setCatalog(state.catalog);
      }
    } catch {
      // Mantém cache local se o servidor estiver temporariamente indisponível
    }
  }, [showToast]);

  useEffect(() => {
    serverApi
      .getDirectory()
      .then((dir) => setDemoEnabled(Boolean(dir.demoEnabled)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      sessionRepository.clear();
      setSession(null);
      setManagerPreviewTechId(null);
      setOrders([]);
      setNotifications([]);
      setScheduleNotes([]);
      if (offlineQueue.count() === 0) {
        workOrderRepository.saveAll([]);
        notificationRepository.saveAll([]);
        scheduleNoteRepository.saveAll([]);
      }
      setActiveReportOrderId(null);
      setPdfOrderId(null);
      setActiveBillingOrderId(null);
      setBillingPdfOrderId(null);
      showToast('Sessão expirada. Introduza o seu PIN novamente.');
    });
    return () => setUnauthorizedHandler(null);
  }, [showToast]);

  // Reenviar fila offline assim que a ligação regressar
  useEffect(() => {
    if (isOnline && isAuthenticated) {
      void syncFromServer();
    }
  }, [isOnline, isAuthenticated, syncFromServer]);

  // Sincronização inicial e tempo real via SSE com o servidor da empresa
  useEffect(() => {
    if (!isAuthenticated) return;
    void syncFromServer();

    const unsubscribe = serverApi.subscribeEvents(
      (event: ServerEvent) => {
        if ('sourceClientId' in event && event.sourceClientId === CLIENT_ID) {
          return;
        }

        if (event.type === 'technician:upserted') {
          setTechnicians((prev) => {
            const exists = prev.some((t) => t.id === event.technician.id);
            const next = exists
              ? prev.map((t) => (t.id === event.technician.id ? event.technician : t))
              : [...prev, event.technician];
            technicianRepository.saveAll(next);
            return next;
          });
        } else if (event.type === 'technician:deleted') {
          setTechnicians((prev) => {
            const next = prev.filter((t) => t.id !== event.technicianId);
            technicianRepository.saveAll(next);
            return next;
          });
          setOrders((prev) => {
            const next = prev.map((o) => stripTechnicianFromOrder(o, event.technicianId));
            workOrderRepository.saveAll(next);
            return next;
          });
        } else if (event.type === 'manager:upserted') {
          setManagers((prev) => {
            const exists = prev.some((m) => m.id === event.manager.id);
            const next = exists
              ? prev.map((m) => (m.id === event.manager.id ? event.manager : m))
              : [...prev, event.manager];
            managerRepository.saveAll(next);
            return next;
          });
          if (sessionRef.current?.managerId === event.manager.id) {
            setSession({ ...sessionRef.current, userName: event.manager.name });
          }
        } else if (event.type === 'manager:deleted') {
          setManagers((prev) => {
            const next = prev.filter((m) => m.id !== event.managerId);
            managerRepository.saveAll(next);
            return next;
          });
          if (sessionRef.current?.managerId === event.managerId) {
            setAuthToken(null);
            sessionRepository.clear();
            setManagerPreviewTechId(null);
            setSession(null);
          }
        } else if (event.type === 'schedule-note:upserted') {
          setScheduleNotes((prev) => {
            const exists = prev.some((n) => n.id === event.note.id);
            const next = exists
              ? prev.map((n) => (n.id === event.note.id ? event.note : n))
              : [...prev, event.note];
            scheduleNoteRepository.saveAll(next);
            return next;
          });
        } else if (event.type === 'schedule-note:deleted') {
          setScheduleNotes((prev) => {
            const next = prev.filter((n) => n.id !== event.noteId);
            scheduleNoteRepository.saveAll(next);
            return next;
          });
        } else if (event.type === 'order:upserted') {
          setOrders((prev) => {
            const exists = prev.some((o) => o.id === event.order.id);
            const next = exists
              ? prev.map((o) => (o.id === event.order.id ? event.order : o))
              : [event.order, ...prev];
            workOrderRepository.saveAll(next);
            return next;
          });
        } else if (event.type === 'order:deleted') {
          setOrders((prev) => {
            const next = prev.filter((o) => o.id !== event.orderId);
            workOrderRepository.saveAll(next);
            return next;
          });
        } else if (event.type === 'notification:added') {
          setNotifications((prev) => {
            if (prev.some((n) => n.id === event.notification.id)) {
              return prev;
            }
            const next = [event.notification, ...prev].slice(0, 150);
            notificationRepository.saveAll(next);
            return next;
          });
          const activeSession = sessionRef.current;
          const isManagerAlert = event.notification.recipientRole === 'gestor';
          if (
            !isManagerAlert &&
            activeSession?.role === 'tecnico' &&
            activeSession.technicianId === event.notification.technicianId &&
            !event.notification.read
          ) {
            sendBrowserNotification(event.notification.title, event.notification.message);
            showToast(event.notification.title);
          } else if (isManagerAlert && activeSession?.role === 'gestor' && !event.notification.read) {
            sendBrowserNotification(event.notification.title, event.notification.message);
            showToast(event.notification.title);
          }
        } else if (event.type === 'notifications:updated') {
          notificationRepository.saveAll(event.notifications);
          setNotifications(event.notifications);
        } else if (event.type === 'catalog:updated') {
          catalogRepository.save(event.catalog);
          setCatalog(event.catalog);
        } else if (event.type === 'db:reset') {
          technicianRepository.saveAll(event.state.technicians);
          workOrderRepository.saveAll(event.state.orders);
          notificationRepository.saveAll(event.state.notifications);
          setTechnicians(event.state.technicians);
          setOrders(event.state.orders);
          setNotifications(event.state.notifications);
          if (event.state.catalog) {
            catalogRepository.save(event.state.catalog);
            setCatalog(event.state.catalog);
          }
          if (Array.isArray(event.state.managers) && event.state.managers.length > 0) {
            managerRepository.saveAll(event.state.managers);
            setManagers(event.state.managers);
          }
          if (Array.isArray(event.state.scheduleNotes)) {
            scheduleNoteRepository.saveAll(event.state.scheduleNotes);
            setScheduleNotes(event.state.scheduleNotes);
          }
        }
      },
      () => {
        void syncFromServer();
      }
    );

    return unsubscribe;
  }, [isAuthenticated, showToast, syncFromServer]);

  // Fallback entre separadores no mesmo browser
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'save21_avac_work_orders_v4') {
        setOrders(workOrderRepository.getAll());
      } else if (e.key === 'save21_avac_technicians_v1') {
        setTechnicians(technicianRepository.getAll());
      } else if (e.key === 'save21_avac_managers_v1') {
        setManagers(managerRepository.getAll());
      } else if (e.key === 'save21_avac_schedule_notes_v1') {
        setScheduleNotes(scheduleNoteRepository.getAll());
      } else if (e.key === 'save21_avac_catalog_v1') {
        setCatalog(catalogRepository.get());
      } else if (e.key === 'save21_avac_notifications_v1') {
        const latest = notificationRepository.getAll();
        setNotifications((prev) => {
          const prevIds = new Set(prev.map((n) => n.id));
          if (session?.role === 'tecnico' && session.technicianId) {
            const newestForTech = latest.find(
              (n) =>
                !prevIds.has(n.id) &&
                n.recipientRole !== 'gestor' &&
                n.technicianId === session.technicianId &&
                !n.read
            );
            if (newestForTech) {
              sendBrowserNotification(newestForTech.title, newestForTech.message);
            }
          } else if (session?.role === 'gestor') {
            const newestForManager = latest.find(
              (n) => !prevIds.has(n.id) && n.recipientRole === 'gestor' && !n.read
            );
            if (newestForManager) {
              sendBrowserNotification(newestForManager.title, newestForManager.message);
            }
          }
          return latest;
        });
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [session?.role, session?.technicianId]);

  const handleLogin = (nextSession: AuthSession) => {
    sessionRepository.clear();
    setManagerPreviewTechId(null);
    setSession(nextSession);
    setActiveReportOrderId(null);
    setPdfOrderId(null);
    setActiveBillingOrderId(null);
    setBillingPdfOrderId(null);
    setIsManagerNotifOpen(false);
    setIsTechNotifOpen(false);
    void syncFromServer();
  };

  const handleLogout = () => {
    void serverApi.logout();
    sessionRepository.clear();
    setAuthToken(null);
    setSession(null);
    setManagerPreviewTechId(null);
    setOrders([]);
    setNotifications([]);
    setScheduleNotes([]);
    if (offlineQueue.count() === 0) {
      workOrderRepository.saveAll([]);
      notificationRepository.saveAll([]);
      scheduleNoteRepository.saveAll([]);
    }
    setIsFormModalOpen(false);
    setIsTechModalOpen(false);
    setIsManagerModalOpen(false);
    setIsCatalogModalOpen(false);
    setIsManagerPinModalOpen(false);
    setLastAssignmentNotice(null);
    setLastPartsEmailPayload(null);
    setLastCustomerEmailPayload(null);
    setActiveReportOrderId(null);
    setPdfOrderId(null);
    setActiveBillingOrderId(null);
    setBillingPdfOrderId(null);
    setIsManagerNotifOpen(false);
    setIsTechNotifOpen(false);
  };

  const handleSwitchProfileQuick = async () => {
    if (!session) return;
    if (session.role === 'gestor') {
      if (managerPreviewTechId) {
        setManagerPreviewTechId(null);
        setActiveReportOrderId(null);
        setIsTechNotifOpen(false);
        return;
      }
      const tech = technicians[0];
      if (!tech) {
        showToast('Adicione pelo menos um técnico em «Equipa Técnica» antes de alternar.');
        return;
      }
      setManagerPreviewTechId(tech.id);
      setActiveReportOrderId(null);
      setIsManagerNotifOpen(false);
    } else if (session.isDemo) {
      const defaultManager = managers[0] ?? DEFAULT_MANAGERS[0];
      try {
        const { session: demoManagerSession } = await serverApi.login({
          role: 'gestor',
          managerId: defaultManager.id,
          isDemo: true,
        });
        handleLogin(demoManagerSession);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Modo demonstração desativado.');
      }
    }
  };

  const handleChangeTechnician = async (techId: string) => {
    const tech = technicians.find((t) => t.id === techId) ?? technicians[0];
    if (!tech || !session) return;
    if (session.role === 'gestor') {
      setManagerPreviewTechId(tech.id);
      setActiveReportOrderId(null);
      return;
    }
    if (session.isDemo) {
      try {
        const { session: nextSession } = await serverApi.login({
          role: 'tecnico',
          technicianId: tech.id,
          isDemo: true,
        });
        setSession(nextSession);
        setActiveReportOrderId(null);
        void syncFromServer();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Não foi possível alternar de técnico.');
      }
    }
  };

  const handleDownloadBackup = async () => {
    try {
      await serverApi.downloadBackup();
      showToast('Cópia de segurança descarregada.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Não foi possível descarregar a cópia de segurança.'
      );
    }
  };

  const emitOrderNotification = useCallback(
    (
      order: WorkOrder,
      kind: NotificationKind,
      actorName?: string,
      targetTechnicianId?: string
    ) => {
      const newNotif = createNotificationForOrder(order, kind, actorName, targetTechnicianId);
      const nextNotifs = notificationRepository.add(newNotif);
      setNotifications(nextNotifs);
      void serverApi.addNotification(newNotif).catch(() => {
        offlineQueue.enqueue({ kind: 'notification:add', payload: newNotif });
        setPendingSyncCount(offlineQueue.count());
      });
      return newNotif;
    },
    []
  );

  const persistOrderUpdate = (order: WorkOrder) => {
    const auditedOrder: WorkOrder = {
      ...order,
      createdBy: order.createdBy?.trim() || session?.userName,
      lastModifiedBy: session?.userName ?? order.lastModifiedBy,
      updatedAt: new Date().toISOString(),
    };
    const nextOrders = workOrderRepository.upsert(auditedOrder);
    setOrders(nextOrders);
    void serverApi.upsertWorkOrder(auditedOrder).catch(() => {
      offlineQueue.enqueue({ kind: 'order:upsert', payload: auditedOrder });
      setPendingSyncCount(offlineQueue.count());
      showToast('Guardado em modo offline. Será sincronizado automaticamente quando houver rede.');
    });
    return auditedOrder;
  };

  const handleSaveOrderFromManager = (order: WorkOrder) => {
    const previousOrder = orders.find((o) => o.id === order.id);
    const sanitizedOrder: WorkOrder = !order.scheduledDate?.trim()
      ? {
          ...order,
          scheduledDate: '',
          technicianId: '',
          additionalTechnicianIds: undefined,
          status: order.status === 'Agendado' ? 'Novo' : order.status,
        }
      : order;
    const savedOrder = persistOrderUpdate(sanitizedOrder);
    setIsFormModalOpen(false);
    setEditingOrder(undefined);
    setDuplicateFromOrder(undefined);
    setPresetSlot(undefined);

    if (!savedOrder.scheduledDate?.trim()) {
      const zoneLabel = formatCustomerZoneAndCity(savedOrder.customer);
      const locationSuffix = zoneLabel ? ` (${zoneLabel})` : '';
      showToast(`Ordem ${savedOrder.orderNumber} guardada em «Por Agendar»${locationSuffix}.`);
      return;
    }

    const previousIds = previousOrder ? getOrderTechnicianIds(previousOrder) : [];
    const nextIds = getOrderTechnicianIds(savedOrder);
    const scheduleChanged = Boolean(
      previousOrder &&
        (previousOrder.scheduledDate !== savedOrder.scheduledDate ||
          previousOrder.scheduledPeriod !== savedOrder.scheduledPeriod)
    );
    const becameUrgent = Boolean(
      previousOrder && previousOrder.priority !== 'Urgente' && savedOrder.priority === 'Urgente'
    );

    const notifiedTechs: Technician[] = [];
    for (const techId of nextIds) {
      const targetTech = technicians.find((t) => t.id === techId);
      if (!targetTech) continue;

      let notifKind: NotificationKind | null = null;
      if (!previousOrder) {
        notifKind = savedOrder.priority === 'Urgente' ? 'urgente' : 'nova_ot';
      } else if (!previousIds.includes(techId)) {
        notifKind =
          techId === savedOrder.technicianId && previousOrder.technicianId
            ? 'reatribuida'
            : savedOrder.priority === 'Urgente'
              ? 'urgente'
              : 'nova_ot';
      } else if (scheduleChanged) {
        notifKind = 'reagendada';
      } else if (becameUrgent) {
        notifKind = 'urgente';
      }

      if (notifKind) {
        const newNotif = emitOrderNotification(
          savedOrder,
          notifKind,
          session?.userName,
          targetTech.id
        );
        sendBrowserNotification(newNotif.title, newNotif.message);
        notifiedTechs.push(targetTech);
      }
    }

    const assignedTeam = getOrderTechnicians(savedOrder, technicians);
    const scheduleConflictEntries =
      savedOrder.status !== 'Concluído'
        ? assignedTeam
            .map((t) => ({
              tech: t,
              conflicts: getTechnicianScheduleConflicts(
                scheduleNotes,
                t.id,
                savedOrder.scheduledDate,
                savedOrder.scheduledPeriod
              ),
            }))
            .filter((entry) => entry.conflicts.length > 0)
        : [];

    if (notifiedTechs.length > 0) {
      setLastAssignmentNotice({
        order: savedOrder,
        technician: notifiedTechs[0],
        additionalTechnicians: notifiedTechs.slice(1),
      });
      if (scheduleConflictEntries.length > 0) {
        const firstConflict = scheduleConflictEntries[0];
        showToast(
          `Aviso: ${savedOrder.orderNumber} agendada para ${firstConflict.tech.name}, que tem ${firstConflict.conflicts[0].type} (${firstConflict.conflicts[0].title}).`
        );
      } else {
        const names = notifiedTechs.map((t) => t.name).join(' + ');
        showToast(
          `Ordem ${savedOrder.orderNumber} guardada e ${
            notifiedTechs.length > 1 ? `técnicos ${names} notificados` : `técnico ${names} notificado`
          }.`
        );
      }
    } else if (scheduleConflictEntries.length > 0) {
      const firstConflict = scheduleConflictEntries[0];
      showToast(
        `Aviso: ${savedOrder.orderNumber} mantida em conflito com ${firstConflict.conflicts[0].type} de ${firstConflict.tech.name}.`
      );
    } else {
      showToast(`Ordem ${savedOrder.orderNumber} guardada com sucesso.`);
    }
  };

  const handleBatchScheduleOrdersFromManager = (ordersToUpdate: WorkOrder[], zoneLabel?: string) => {
    if (ordersToUpdate.length === 0) return;
    if (ordersToUpdate.length === 1) {
      handleSaveOrderFromManager(ordersToUpdate[0]);
      return;
    }

    const savedList: WorkOrder[] = [];
    for (const order of ordersToUpdate) {
      const savedOrder = persistOrderUpdate(order);
      savedList.push(savedOrder);
      const nextIds = getOrderTechnicianIds(savedOrder);
      for (const techId of nextIds) {
        const targetTech = technicians.find((t) => t.id === techId);
        if (!targetTech) continue;
        const kind: NotificationKind = savedOrder.priority === 'Urgente' ? 'urgente' : 'nova_ot';
        const notif = emitOrderNotification(savedOrder, kind, session?.userName, targetTech.id);
        sendBrowserNotification(notif.title, notif.message);
      }
    }

    const first = savedList[0];
    const firstTech = technicians.find((t) => t.id === first.technicianId);
    if (firstTech) {
      setLastAssignmentNotice({
        order: first,
        technician: firstTech,
      });
    }
    const zoneSuffix = zoneLabel ? ` (${zoneLabel})` : '';
    const techSuffix = firstTech ? ` para ${firstTech.name}` : '';
    showToast(`${savedList.length} OTs${zoneSuffix} agendadas${techSuffix}.`);
  };

  const handleDeleteOrder = (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    const nextOrders = workOrderRepository.delete(orderId);
    setOrders(nextOrders);
    void serverApi.deleteWorkOrder(orderId).catch(() => {
      offlineQueue.enqueue({ kind: 'order:delete', payload: { orderId } });
      setPendingSyncCount(offlineQueue.count());
    });
    setIsFormModalOpen(false);
    setEditingOrder(undefined);
    setPresetSlot(undefined);
    showToast(
      target ? `Ordem ${target.orderNumber} eliminada.` : 'Ordem de trabalho eliminada.'
    );
  };

  const handleSaveTechnician = (technician: Technician) => {
    const nextTechnicians = technicianRepository.upsert(technician);
    setTechnicians(nextTechnicians);
    void serverApi.upsertTechnician(technician).catch(() => {
      offlineQueue.enqueue({ kind: 'technician:upsert', payload: technician });
      setPendingSyncCount(offlineQueue.count());
      showToast('Técnico guardado em modo offline. A aguardar rede para sincronizar.');
    });
    if (session?.technicianId === technician.id) {
      setSession({ ...session, userName: technician.name });
    }
    setIsTechModalOpen(false);
    setEditingTechnician(undefined);
    showToast(`Dados do técnico ${technician.name} guardados.`);
  };

  const handleDeleteTechnician = (technicianId: string) => {
    const nextTechnicians = technicianRepository.delete(technicianId);
    setTechnicians(nextTechnicians);
    const nextNotes = scheduleNotes.filter((n) => n.technicianId !== technicianId);
    scheduleNoteRepository.saveAll(nextNotes);
    setScheduleNotes(nextNotes);
    // Libertar OTs atribuídas ao técnico removido (principal ou apoio)
    const updatedOrders = orders.map((order) => stripTechnicianFromOrder(order, technicianId));
    workOrderRepository.saveAll(updatedOrders);
    setOrders(updatedOrders);
    void serverApi.deleteTechnician(technicianId).catch(() => {
      offlineQueue.enqueue({ kind: 'technician:delete', payload: { technicianId } });
      setPendingSyncCount(offlineQueue.count());
    });
    setIsTechModalOpen(false);
    setEditingTechnician(undefined);
    showToast('Técnico removido da equipa.');
  };

  const handleSaveScheduleNotesBatch = (notesToSave: TechnicianScheduleNote[]) => {
    if (notesToSave.length === 0) return;
    let next = scheduleNoteRepository.getAll();
    for (const note of notesToSave) {
      const exists = next.some((item) => item.id === note.id);
      next = exists
        ? next.map((item) => (item.id === note.id ? note : item))
        : [...next, note];
    }
    scheduleNoteRepository.saveAll(next);
    setScheduleNotes(next);

    let offlineQueued = false;
    const conflictNumbersSet = new Set<string>();
    const conflictTechNamesSet = new Set<string>();
    const notifiedConflictPairs = new Set<string>();

    for (const note of notesToSave) {
      void serverApi.upsertScheduleNote(note).catch(() => {
        offlineQueue.enqueue({ kind: 'schedule-note:upsert', payload: note });
        setPendingSyncCount(offlineQueue.count());
        if (!offlineQueued) {
          offlineQueued = true;
          showToast('Registo de agenda guardado offline. Será sincronizado quando houver rede.');
        }
      });

      if (isUnavailabilityNote(note)) {
        const tech = technicians.find((t) => t.id === note.technicianId);
        const conflictingOrders = orders.filter(
          (o) =>
            o.status !== 'Concluído' &&
            isTechnicianAssignedToOrder(o, note.technicianId) &&
            o.scheduledDate === note.date &&
            periodsOverlap(note.period, o.scheduledPeriod)
        );

        if (tech && conflictingOrders.length > 0) {
          conflictTechNamesSet.add(tech.name);
          for (const conflictOrder of conflictingOrders) {
            conflictNumbersSet.add(conflictOrder.orderNumber);
            const pairKey = `${conflictOrder.id}:${note.id}`;
            if (notifiedConflictPairs.has(pairKey)) continue;
            notifiedConflictPairs.add(pairKey);
            const conflictNotif = createConflictNotificationForOrder(conflictOrder, tech, note);
            const nextNotifs = notificationRepository.add(conflictNotif);
            setNotifications(nextNotifs);
            void serverApi.addNotification(conflictNotif).catch(() => {
              offlineQueue.enqueue({ kind: 'notification:add', payload: conflictNotif });
              setPendingSyncCount(offlineQueue.count());
            });
            sendBrowserNotification(conflictNotif.title, conflictNotif.message);
          }
        }
      }
    }

    if (conflictNumbersSet.size > 0) {
      const orderNumbers = Array.from(conflictNumbersSet).join(', ');
      const techLabel = Array.from(conflictTechNamesSet).join(', ');
      showToast(
        notesToSave.length > 1
          ? `${notesToSave.length} dias registados. Atenção: conflito com ${orderNumbers} (${techLabel}).`
          : `Registo guardado. Atenção: conflito com ${orderNumbers} (${techLabel}) — gestão alertada.`
      );
      return;
    }

    showToast(
      notesToSave.length > 1
        ? `${notesToSave.length} dias registados na agenda.`
        : 'Registo guardado na agenda.'
    );
  };

  const handleSaveScheduleNote = (note: TechnicianScheduleNote) => {
    handleSaveScheduleNotesBatch([note]);
  };

  const handleDeleteScheduleNote = (noteId: string) => {
    const next = scheduleNoteRepository.delete(noteId);
    setScheduleNotes(next);
    void serverApi.deleteScheduleNote(noteId).catch(() => {
      offlineQueue.enqueue({ kind: 'schedule-note:delete', payload: { noteId } });
      setPendingSyncCount(offlineQueue.count());
    });
    showToast('Registo removido da agenda.');
  };

  const handleSaveManager = async (payload: {
    id: string;
    name: string;
    roleTitle: string;
    email: string;
    pin?: string;
  }) => {
    const { manager, managers: updatedManagers } = await serverApi.upsertManager(payload);
    managerRepository.saveAll(updatedManagers);
    setManagers(updatedManagers);
    if (session?.managerId === manager.id) {
      setSession({ ...session, userName: manager.name });
    }
    setIsManagerModalOpen(false);
    setEditingManager(undefined);
    showToast(`Dados do gestor ${manager.name} guardados.`);
  };

  const handleDeleteManager = async (managerId: string) => {
    const { managers: updatedManagers } = await serverApi.deleteManager(managerId);
    managerRepository.saveAll(updatedManagers);
    setManagers(updatedManagers);
    setIsManagerModalOpen(false);
    setEditingManager(undefined);
    showToast('Gestor removido da plataforma.');
  };

  const handleSaveCatalog = (updated: PricingCatalog) => {
    catalogRepository.save(updated);
    setCatalog(updated);
    setIsCatalogModalOpen(false);
    void serverApi.saveCatalog(updated).catch(() => {
      offlineQueue.enqueue({ kind: 'catalog:upsert', payload: updated });
      setPendingSyncCount(offlineQueue.count());
      showToast('Preçário guardado em modo offline.');
    });
    showToast('Preçário base Save21 atualizado.');
  };

  const handleSavePartsDepartmentEmail = (email: string) => {
    const updated: PricingCatalog = {
      ...catalog,
      partsDepartmentEmail: email.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };
    catalogRepository.save(updated);
    setCatalog(updated);
    void serverApi.saveCatalog(updated).catch(() => {
      offlineQueue.enqueue({ kind: 'catalog:upsert', payload: updated });
      setPendingSyncCount(offlineQueue.count());
    });
  };

  const handleResetDemo = () => {
    const nextOrders = workOrderRepository.resetToDemo();
    const nextTechnicians = technicianRepository.resetToDemo();
    const nextNotifications = notificationRepository.resetToDemo();
    setOrders(nextOrders);
    setTechnicians(nextTechnicians);
    setNotifications(nextNotifications);
    setLastAssignmentNotice(null);
    void serverApi.resetDemo().catch(() => undefined);
    showToast('Dados de demonstração repostos.');
  };

  const handleMarkNotificationRead = (notificationId: string) => {
    setNotifications(notificationRepository.markRead(notificationId));
    void serverApi.markNotificationRead(notificationId).catch(() => undefined);
  };

  const handleMarkAllNotificationsRead = (techId: string) => {
    setNotifications(notificationRepository.markAllReadForTechnician(techId));
    void serverApi.markAllNotificationsRead(techId).catch(() => undefined);
    showToast('Todas as notificações marcadas como lidas.');
  };

  const handleMarkAllManagerNotificationsRead = () => {
    setNotifications(notificationRepository.markAllReadForManager());
    void serverApi.markAllManagerNotificationsRead().catch(() => undefined);
    showToast('Notificações de gestão marcadas como lidas.');
  };

  const handleCopyAssignmentMessage = async (
    order: WorkOrder,
    tech: Technician,
    companionTechnicians: Technician[] = []
  ) => {
    const msg = buildTechAssignmentMessage(order, tech, companionTechnicians);
    try {
      await navigator.clipboard.writeText(msg);
      showToast(`Mensagem da OT ${order.orderNumber} copiada para enviar a ${tech.name}.`);
    } catch {
      showToast('Não foi possível copiar automaticamente. Utilize o botão WhatsApp ou SMS.');
    }
  };

  const handleStartIntervention = (updatedOrder: WorkOrder) => {
    const saved = persistOrderUpdate(updatedOrder);
    const techIdToClear =
      session?.role === 'tecnico'
        ? session.technicianId || saved.technicianId
        : saved.technicianId;
    if (techIdToClear) {
      setNotifications(
        notificationRepository.markOrderNotificationsRead(techIdToClear, saved.id)
      );
      void serverApi
        .markOrderNotificationsRead(techIdToClear, saved.id)
        .catch(() => undefined);
    }
    setActiveReportOrderId(saved.id);
    showToast(`Intervenção iniciada (${saved.report?.arrivalTime}).`);
  };

  const emitReturnPartNotificationIfNeeded = (
    previous: WorkOrder | undefined,
    saved: WorkOrder
  ) => {
    const prevReturnIds = new Set(
      (previous?.requestedParts ?? [])
        .filter((p) => p.status === 'Para Devolver ao Dept. Peças')
        .map((p) => p.id)
    );
    const newlyReturned = (saved.requestedParts ?? []).filter(
      (p) => p.status === 'Para Devolver ao Dept. Peças' && !prevReturnIds.has(p.id)
    );
    if (newlyReturned.length > 0) {
      emitOrderNotification(saved, 'peca_devolucao', session?.userName);
    }
  };

  const handleQuickUpdateTechnicianOrder = (updatedOrder: WorkOrder) => {
    const previous = orders.find((o) => o.id === updatedOrder.id);
    const saved = persistOrderUpdate(updatedOrder);
    emitReturnPartNotificationIfNeeded(previous, saved);
    showToast(`Peças da ${saved.orderNumber} atualizadas.`);
  };

  const handleSaveReportDraft = (updatedOrder: WorkOrder) => {
    const previous = orders.find((o) => o.id === updatedOrder.id);
    const saved = persistOrderUpdate(updatedOrder);
    if (saved.status === 'Aguarda Peça' && previous?.status !== 'Aguarda Peça') {
      emitOrderNotification(saved, 'aguarda_peca', session?.userName);
    }
    emitReturnPartNotificationIfNeeded(previous, saved);
    showToast('Rascunho da folha de serviço guardado.');
  };

  const handleFinalizeReport = (updatedOrder: WorkOrder) => {
    const previous = orders.find((o) => o.id === updatedOrder.id);
    const saved = persistOrderUpdate(updatedOrder);
    const managerKind: NotificationKind =
      saved.status === 'Aguarda Peça' ? 'aguarda_peca' : 'ot_concluida';
    emitOrderNotification(saved, managerKind, session?.userName);
    emitReturnPartNotificationIfNeeded(previous, saved);
    setActiveReportOrderId(null);
    setPdfOrderId(saved.id);
    showToast('Intervenção finalizada. Folha de Serviço A4 gerada.');
  };

  const handleSaveBillingDraft = (updatedOrder: WorkOrder) => {
    const saved = persistOrderUpdate(updatedOrder);
    showToast(`Folha de faturação ${saved.billing?.billingNumber ?? ''} guardada.`);
  };

  const handleEmitBillingAndViewPdf = (updatedOrder: WorkOrder) => {
    const saved = persistOrderUpdate(updatedOrder);
    setActiveBillingOrderId(null);
    setBillingPdfOrderId(saved.id);
    showToast(`Folha de faturação ${saved.billing?.billingNumber ?? ''} emitida.`);
  };

  const managerNotifications = useMemo(
    () => notifications.filter((n) => n.recipientRole === 'gestor'),
    [notifications]
  );

  // Ecrã de Login
  if (!session) {
    return <LoginView technicians={technicians} managers={managers} onLogin={handleLogin} />;
  }

  // Vista de Impressão / PDF (A4) da Folha de Serviço
  const pdfOrder = pdfOrderId ? orders.find((o) => o.id === pdfOrderId) : undefined;
  if (pdfOrder) {
    const tech = technicians.find((t) => t.id === pdfOrder.technicianId);
    return (
      <ServiceSheetA4
        order={pdfOrder}
        technician={tech}
        technicians={technicians}
        onBack={() => setPdfOrderId(null)}
      />
    );
  }

  // Vista de Impressão / PDF (A4) da Folha de Faturação
  const billingPdfOrder = billingPdfOrderId
    ? orders.find((o) => o.id === billingPdfOrderId)
    : undefined;
  if (billingPdfOrder && billingPdfOrder.billing) {
    const tech = technicians.find((t) => t.id === billingPdfOrder.technicianId);
    return (
      <BillingSheetA4
        order={billingPdfOrder}
        technician={tech}
        onEditBilling={() => {
          setBillingPdfOrderId(null);
          setActiveBillingOrderId(billingPdfOrder.id);
        }}
        onBack={() => setBillingPdfOrderId(null)}
      />
    );
  }

  const activeReportOrder = activeReportOrderId
    ? orders.find((o) => o.id === activeReportOrderId)
    : undefined;

  const activeBillingOrder = activeBillingOrderId
    ? orders.find((o) => o.id === activeBillingOrderId)
    : undefined;

  const isPreviewingTechnician = session.role === 'gestor' && Boolean(managerPreviewTechId);
  const effectiveRole: 'gestor' | 'tecnico' = isPreviewingTechnician ? 'tecnico' : session.role;
  const activeTechId =
    (isPreviewingTechnician ? managerPreviewTechId : session.technicianId) ??
    technicians[0]?.id ??
    '';
  const activeTechObj = technicians.find((t) => t.id === activeTechId);
  const unreadTechNotifsCount =
    effectiveRole === 'tecnico'
      ? notifications.filter(
          (n) => n.technicianId === activeTechId && n.recipientRole !== 'gestor' && !n.read
        ).length
      : 0;
  const unreadManagerNotifsCount =
    effectiveRole === 'gestor'
      ? managerNotifications.filter((n) => !n.read).length
      : 0;

  return (
    <div className="min-h-screen bg-[#EEF2F7] flex flex-col">
      {/* Barra Superior Corporativa */}
      <header className="no-print sticky top-0 z-30 border-t-2 border-t-[#164E87] border-b border-slate-200 bg-white shadow-2xs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3 sm:gap-6">
          {/* Zona 1: Marca */}
          <Save21Logo variant="dark" size="sm" />

          {/* Zona 2: Contexto de Perfil */}
          <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-600">
            <span className="text-slate-900 font-semibold whitespace-nowrap shrink-0">
              {effectiveRole === 'gestor'
                ? `Gestor · ${session.userName}`
                : isPreviewingTechnician
                  ? `Vista Técnico · ${activeTechObj?.name ?? session.userName}`
                  : `Técnico · ${session.userName}`}
            </span>
            {(session.role === 'gestor' || session.isDemo) && (
              <button
                type="button"
                onClick={() => void handleSwitchProfileQuick()}
                className="inline-flex items-center gap-1.5 text-[#164E87] hover:text-[#123F6D] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {effectiveRole === 'gestor'
                  ? 'Alternar para Técnico'
                  : isPreviewingTechnician
                    ? 'Voltar a Gestor'
                    : 'Alternar para Gestor'}
              </button>
            )}
          </nav>

          {/* Zona 3: Ações e Conectividade */}
          <div className="flex items-center gap-2 shrink-0">
            {(!isOnline || pendingSyncCount > 0) && (
              <button
                type="button"
                onClick={() => void syncFromServer()}
                title={
                  !isOnline
                    ? 'Modo offline ativo: alterações guardadas localmente'
                    : `${pendingSyncCount} alteração(ões) por sincronizar`
                }
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  !isOnline
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-blue-200 bg-blue-50 text-blue-900'
                }`}
              >
                {!isOnline ? (
                  <CloudOff className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Wifi className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {!isOnline
                    ? pendingSyncCount > 0
                      ? `Offline (${pendingSyncCount})`
                      : 'Offline'
                    : `Sincronizar (${pendingSyncCount})`}
                </span>
              </button>
            )}

            <PWAInstallButton />

            {effectiveRole === 'gestor' && !activeBillingOrder && (
              <button
                type="button"
                onClick={() => setIsManagerNotifOpen((prev) => !prev)}
                aria-label={`Alertas dos técnicos (${unreadManagerNotifsCount} por ler)`}
                className={`relative min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border px-2.5 py-1.5 cursor-pointer ${
                  isManagerNotifOpen
                    ? 'border-[#164E87] bg-blue-50 text-[#164E87]'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Bell className="h-4 w-4" />
                {unreadManagerNotifsCount > 0 && (
                  <span className="ml-1 inline-flex items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums leading-none">
                    {unreadManagerNotifsCount}
                  </span>
                )}
              </button>
            )}

            {effectiveRole === 'tecnico' && (
              <button
                type="button"
                onClick={() => {
                  setActiveReportOrderId(null);
                  setIsTechNotifOpen((prev) => !prev);
                }}
                aria-label={`Notificações (${unreadTechNotifsCount} por ler)`}
                className="relative min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadTechNotifsCount > 0 && (
                  <span className="ml-1 inline-flex items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums leading-none">
                    {unreadTechNotifsCount}
                  </span>
                )}
              </button>
            )}

            {(session.role === 'gestor' || session.isDemo) && (
              <button
                type="button"
                onClick={() => void handleSwitchProfileQuick()}
                className="md:hidden min-h-[40px] inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {effectiveRole === 'gestor' ? 'Técnico' : 'Gestor'}
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      {/* Notificação discreta */}
      {toastMessage && (
        <div className="no-print fixed bottom-4 right-4 z-50 rounded-xl bg-[#164E87] px-4 py-3 text-xs font-semibold text-white shadow-lg">
          {toastMessage}
        </div>
      )}

      {/* Conteúdo Principal */}
      <main className="flex-1">
        {effectiveRole === 'gestor' ? (
          activeBillingOrder ? (
            <BillingSheetEditor
              order={activeBillingOrder}
              technician={technicians.find((t) => t.id === activeBillingOrder.technicianId)}
              nextBillingNumber={workOrderRepository.generateNextBillingNumber(orders)}
              catalog={catalog}
              onSaveDraft={handleSaveBillingDraft}
              onEmitAndViewPdf={handleEmitBillingAndViewPdf}
              onViewServiceReportPdf={(order) => setPdfOrderId(order.id)}
              onBack={() => setActiveBillingOrderId(null)}
            />
          ) : (
            <ManagerDashboard
              orders={orders}
              technicians={technicians}
              managers={managers}
              currentManagerId={session.managerId}
              managerNotifications={managerNotifications}
              scheduleNotes={scheduleNotes}
              onSaveScheduleNotes={handleSaveScheduleNotesBatch}
              onDeleteScheduleNote={handleDeleteScheduleNote}
              isManagerNotifPanelOpen={isManagerNotifOpen}
              onMarkManagerNotificationRead={handleMarkNotificationRead}
              onMarkAllManagerNotificationsRead={handleMarkAllManagerNotificationsRead}
              lastAssignmentNotice={lastAssignmentNotice}
              onDismissAssignmentNotice={() => setLastAssignmentNotice(null)}
              onCopyAssignmentMessage={handleCopyAssignmentMessage}
              onCreateNew={() => {
                setEditingOrder(undefined);
                setDuplicateFromOrder(undefined);
                setPresetSlot(undefined);
                setIsFormModalOpen(true);
              }}
              onCreateForSlot={(technicianId, scheduledDate, scheduledPeriod) => {
                setEditingOrder(undefined);
                setDuplicateFromOrder(undefined);
                setPresetSlot({ technicianId, scheduledDate, scheduledPeriod });
                setIsFormModalOpen(true);
              }}
              onEditOrder={(order) => {
                setEditingOrder(order);
                setDuplicateFromOrder(undefined);
                setPresetSlot(undefined);
                setIsFormModalOpen(true);
              }}
              onDuplicateOrder={(order) => {
                setEditingOrder(undefined);
                setDuplicateFromOrder(order);
                setPresetSlot(undefined);
                setIsFormModalOpen(true);
              }}
              onQuickUpdateOrder={handleSaveOrderFromManager}
              onBatchScheduleOrders={handleBatchScheduleOrdersFromManager}
              onViewPdf={(order) => setPdfOrderId(order.id)}
              onOpenBilling={(order) => setActiveBillingOrderId(order.id)}
              onViewBillingPdf={(order) => setBillingPdfOrderId(order.id)}
              onOpenCatalogModal={() => setIsCatalogModalOpen(true)}
              onOpenManagerPinModal={() => setIsManagerPinModalOpen(true)}
              onDownloadBackup={handleDownloadBackup}
              demoEnabled={Boolean(demoEnabled || session.isDemo)}
              onResetDemoData={handleResetDemo}
              onCreateTechnician={() => {
                setEditingTechnician(undefined);
                setIsTechModalOpen(true);
              }}
              onEditTechnician={(tech) => {
                setEditingTechnician(tech);
                setIsTechModalOpen(true);
              }}
              onCreateManager={() => {
                setEditingManager(undefined);
                setIsManagerModalOpen(true);
              }}
              onEditManager={(manager) => {
                setEditingManager(manager);
                setIsManagerModalOpen(true);
              }}
              partsDepartmentEmail={catalog.partsDepartmentEmail}
              onSavePartsDepartmentEmail={handleSavePartsDepartmentEmail}
              lastPartsEmailPayload={lastPartsEmailPayload}
              onDismissPartsEmailPayload={() => setLastPartsEmailPayload(null)}
              onPartsEmailReady={(payload) => setLastPartsEmailPayload(payload)}
              lastCustomerEmailPayload={lastCustomerEmailPayload}
              onDismissCustomerEmailPayload={() => setLastCustomerEmailPayload(null)}
              onNotifyToast={showToast}
            />
          )
        ) : activeReportOrder ? (
          <TechnicianReportForm
            order={activeReportOrder}
            allOrders={orders}
            technician={technicians.find((t) => t.id === activeReportOrder.technicianId)}
            onSaveDraft={handleSaveReportDraft}
            onFinalize={handleFinalizeReport}
            onBack={() => setActiveReportOrderId(null)}
          />
        ) : (
          <TechnicianView
            orders={orders}
            technicians={technicians}
            activeTechnicianId={activeTechId}
            canSwitchTechnician={Boolean(isPreviewingTechnician || session.isDemo)}
            notifications={notifications.filter((n) => n.recipientRole !== 'gestor')}
            scheduleNotes={scheduleNotes}
            isNotificationPanelOpen={isTechNotifOpen}
            onToggleNotificationPanel={() => setIsTechNotifOpen((prev) => !prev)}
            onMarkNotificationRead={handleMarkNotificationRead}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onNotifyToast={showToast}
            onChangeTechnician={(techId) => void handleChangeTechnician(techId)}
            onUpdateTechnician={handleSaveTechnician}
            onStartIntervention={handleStartIntervention}
            onQuickUpdateOrder={handleQuickUpdateTechnicianOrder}
            onSaveScheduleNote={handleSaveScheduleNote}
            onDeleteScheduleNote={handleDeleteScheduleNote}
            onOpenReport={(order) => {
              const techIdToClear = activeTechId || order.technicianId;
              if (techIdToClear) {
                setNotifications(
                  notificationRepository.markOrderNotificationsRead(techIdToClear, order.id)
                );
                void serverApi
                  .markOrderNotificationsRead(techIdToClear, order.id)
                  .catch(() => undefined);
              }
              setActiveReportOrderId(order.id);
            }}
            onViewPdf={(order) => setPdfOrderId(order.id)}
          />
        )}
      </main>

      {/* Modal de Registo / Edição de OT */}
      {isFormModalOpen && (
        <WorkOrderFormModal
          initialOrder={editingOrder}
          duplicateFrom={duplicateFromOrder}
          presetSlot={presetSlot}
          allOrders={orders}
          scheduleNotes={scheduleNotes}
          nextOrderNumber={workOrderRepository.generateNextOrderNumber(orders)}
          technicians={technicians}
          partsDepartmentEmail={catalog.partsDepartmentEmail}
          onSavePartsDepartmentEmail={handleSavePartsDepartmentEmail}
          onPartsEmailReady={(payload) => setLastPartsEmailPayload(payload)}
          onCustomerEmailReady={(payload) => setLastCustomerEmailPayload(payload)}
          onSave={handleSaveOrderFromManager}
          onDelete={handleDeleteOrder}
          onClose={() => {
            setIsFormModalOpen(false);
            setEditingOrder(undefined);
            setDuplicateFromOrder(undefined);
            setPresetSlot(undefined);
          }}
        />
      )}

      {/* Modal de Registo / Edição de Técnico */}
      {isTechModalOpen && (
        <TechnicianFormModal
          initialTechnician={editingTechnician}
          canDelete={technicians.length > 0}
          onSave={handleSaveTechnician}
          onDelete={handleDeleteTechnician}
          onClose={() => {
            setIsTechModalOpen(false);
            setEditingTechnician(undefined);
          }}
        />
      )}

      {/* Modal de Registo / Edição de Gestor */}
      {isManagerModalOpen && (
        <ManagerFormModal
          initialManager={editingManager}
          canDelete={managers.length > 1}
          isCurrentSession={Boolean(editingManager && editingManager.id === session.managerId)}
          onSave={handleSaveManager}
          onDelete={handleDeleteManager}
          onClose={() => {
            setIsManagerModalOpen(false);
            setEditingManager(undefined);
          }}
        />
      )}

      {/* Modal do Preçário Base */}
      {isCatalogModalOpen && (
        <PricingCatalogModal
          catalog={catalog}
          onSave={handleSaveCatalog}
          onClose={() => setIsCatalogModalOpen(false)}
        />
      )}

      {/* Modal de Alteração de PIN do Gestor */}
      {isManagerPinModalOpen && session.role === 'gestor' && (
        <ManagerPinModal
          managerId={session.managerId ?? managers[0]?.id ?? DEFAULT_MANAGERS[0].id}
          managerName={session.userName}
          onSuccess={() => {
            setIsManagerPinModalOpen(false);
            showToast('PIN pessoal atualizado com sucesso no servidor.');
          }}
          onClose={() => setIsManagerPinModalOpen(false)}
        />
      )}
    </div>
  );
}
