import {
  DEFAULT_MANAGERS,
  DEFAULT_PRICING_CATALOG,
  DEFAULT_TECHNICIANS,
} from '../data/defaults';
import {
  AuthSession,
  PricingCatalog,
  PublicManagerProfile,
  Technician,
  TechnicianNotification,
  TechnicianScheduleNote,
  WorkOrder,
} from '../types';

const STORAGE_KEYS = {
  WORK_ORDERS: 'save21_avac_work_orders_v4',
  TECHNICIANS: 'save21_avac_technicians_v1',
  MANAGERS: 'save21_avac_managers_v1',
  SCHEDULE_NOTES: 'save21_avac_schedule_notes_v1',
  SESSION: 'save21_avac_session_v2',
  NOTIFICATIONS: 'save21_avac_notifications_v1',
  CATALOG: 'save21_avac_catalog_v1',
};

const PUBLIC_SEED_MANAGERS: PublicManagerProfile[] = DEFAULT_MANAGERS.map(({ pin: _pin, ...rest }) => rest);

/**
 * Repositório de dados preparado para migração futura para Supabase.
 * Atualmente persiste em localStorage com pré-população automática.
 */
export const technicianRepository = {
  getAll(): Technician[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TECHNICIANS);
      if (!raw) {
        localStorage.setItem(STORAGE_KEYS.TECHNICIANS, JSON.stringify(DEFAULT_TECHNICIANS));
        return DEFAULT_TECHNICIANS;
      }
      const parsed = JSON.parse(raw) as Technician[];
      if (!Array.isArray(parsed)) {
        localStorage.setItem(STORAGE_KEYS.TECHNICIANS, JSON.stringify(DEFAULT_TECHNICIANS));
        return DEFAULT_TECHNICIANS;
      }
      return parsed.map((tech, idx) => ({
        ...tech,
        email: tech.email ?? `${tech.id}@save21.pt`,
        pin: tech.pin ?? String(2101 + idx),
      }));
    } catch {
      return DEFAULT_TECHNICIANS;
    }
  },

  saveAll(technicians: Technician[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.TECHNICIANS, JSON.stringify(technicians));
    } catch (error) {
      console.error('Erro ao guardar técnicos no armazenamento local:', error);
    }
  },

  upsert(technician: Technician): Technician[] {
    const current = this.getAll();
    const index = current.findIndex((item) => item.id === technician.id);
    const next =
      index >= 0
        ? current.map((item, idx) => (idx === index ? technician : item))
        : [...current, technician];
    this.saveAll(next);
    return next;
  },

  delete(technicianId: string): Technician[] {
    const next = this.getAll().filter((item) => item.id !== technicianId);
    this.saveAll(next);
    return next;
  },

  resetToDemo(): Technician[] {
    this.saveAll(DEFAULT_TECHNICIANS);
    return DEFAULT_TECHNICIANS;
  },
};

export const managerRepository = {
  getAll(): PublicManagerProfile[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MANAGERS);
      if (!raw) {
        localStorage.setItem(STORAGE_KEYS.MANAGERS, JSON.stringify(PUBLIC_SEED_MANAGERS));
        return PUBLIC_SEED_MANAGERS;
      }
      const parsed = JSON.parse(raw) as PublicManagerProfile[];
      if (!Array.isArray(parsed) || parsed.length === 0) {
        localStorage.setItem(STORAGE_KEYS.MANAGERS, JSON.stringify(PUBLIC_SEED_MANAGERS));
        return PUBLIC_SEED_MANAGERS;
      }
      return parsed.map((mgr) => ({
        id: mgr.id,
        name: mgr.name,
        roleTitle: mgr.roleTitle || 'Gestão Técnica & Agendamento',
        email: mgr.email || `${mgr.id}@save21.pt`,
      }));
    } catch {
      return PUBLIC_SEED_MANAGERS;
    }
  },

  saveAll(managers: PublicManagerProfile[]): void {
    try {
      const sanitized = managers.map(({ id, name, roleTitle, email }) => ({
        id,
        name,
        roleTitle,
        email,
      }));
      localStorage.setItem(STORAGE_KEYS.MANAGERS, JSON.stringify(sanitized));
    } catch (error) {
      console.error('Erro ao guardar gestores no armazenamento local:', error);
    }
  },

  upsert(manager: PublicManagerProfile): PublicManagerProfile[] {
    const current = this.getAll();
    const index = current.findIndex((item) => item.id === manager.id);
    const next =
      index >= 0
        ? current.map((item, idx) => (idx === index ? manager : item))
        : [...current, manager];
    this.saveAll(next);
    return next;
  },

  delete(managerId: string): PublicManagerProfile[] {
    const next = this.getAll().filter((item) => item.id !== managerId);
    this.saveAll(next);
    return next;
  },
};

export const workOrderRepository = {
  getAll(): WorkOrder[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.WORK_ORDERS);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as WorkOrder[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveAll(orders: WorkOrder[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.WORK_ORDERS, JSON.stringify(orders));
    } catch (error) {
      console.error('Erro ao guardar OTs no armazenamento local:', error);
    }
  },

  upsert(order: WorkOrder): WorkOrder[] {
    const current = this.getAll();
    const index = current.findIndex((item) => item.id === order.id);
    const updatedOrder: WorkOrder = {
      ...order,
      updatedAt: new Date().toISOString(),
    };
    const next =
      index >= 0
        ? current.map((item, idx) => (idx === index ? updatedOrder : item))
        : [updatedOrder, ...current];
    this.saveAll(next);
    return next;
  },

  delete(orderId: string): WorkOrder[] {
    const next = this.getAll().filter((item) => item.id !== orderId);
    this.saveAll(next);
    return next;
  },

  resetToDemo(): WorkOrder[] {
    this.saveAll([]);
    return [];
  },

  getTechnicians(): Technician[] {
    return technicianRepository.getAll();
  },

  generateNextOrderNumber(existing: WorkOrder[]): string {
    const year = new Date().getFullYear();
    const numbers = existing
      .map((o) => {
        const match = o.orderNumber.match(/(\d+)$/);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !Number.isNaN(n));
    const nextNum = (numbers.length ? Math.max(...numbers) : 0) + 1;
    return `OT-${year}-${String(nextNum).padStart(4, '0')}`;
  },

  generateNextBillingNumber(existing: WorkOrder[]): string {
    const year = new Date().getFullYear();
    const numbers = existing
      .map((o) => {
        const num = o.billing?.billingNumber;
        if (!num) return 0;
        const match = num.match(/(\d+)$/);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !Number.isNaN(n));
    const nextNum = (numbers.length ? Math.max(...numbers) : 0) + 1;
    return `FF-${year}-${String(nextNum).padStart(4, '0')}`;
  },
};

export const sessionRepository = {
  get(): AuthSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SESSION);
      return raw ? (JSON.parse(raw) as AuthSession) : null;
    } catch {
      return null;
    }
  },

  set(session: AuthSession): void {
    try {
      localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
    } catch {
      // ignore
    }
  },

  clear(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.SESSION);
    } catch {
      // ignore
    }
  },
};

export const notificationRepository = {
  getAll(): TechnicianNotification[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as TechnicianNotification[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveAll(items: TechnicianNotification[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(items));
    } catch {
      // ignore
    }
  },

  add(item: TechnicianNotification): TechnicianNotification[] {
    const next = [item, ...this.getAll()].slice(0, 100);
    this.saveAll(next);
    return next;
  },

  markRead(notificationId: string): TechnicianNotification[] {
    const next = this.getAll().map((item) =>
      item.id === notificationId ? { ...item, read: true } : item
    );
    this.saveAll(next);
    return next;
  },

  markOrderNotificationsRead(technicianId: string, orderId: string): TechnicianNotification[] {
    const next = this.getAll().map((item) =>
      item.technicianId === technicianId &&
      item.orderId === orderId &&
      item.recipientRole !== 'gestor'
        ? { ...item, read: true }
        : item
    );
    this.saveAll(next);
    return next;
  },

  markAllReadForTechnician(technicianId: string): TechnicianNotification[] {
    const next = this.getAll().map((item) =>
      item.technicianId === technicianId && item.recipientRole !== 'gestor'
        ? { ...item, read: true }
        : item
    );
    this.saveAll(next);
    return next;
  },

  markAllReadForManager(): TechnicianNotification[] {
    const next = this.getAll().map((item) =>
      item.recipientRole === 'gestor' ? { ...item, read: true } : item
    );
    this.saveAll(next);
    return next;
  },

  resetToDemo(): TechnicianNotification[] {
    this.saveAll([]);
    return [];
  },
};

export const catalogRepository = {
  get(): PricingCatalog {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CATALOG);
      if (!raw) {
        localStorage.setItem(STORAGE_KEYS.CATALOG, JSON.stringify(DEFAULT_PRICING_CATALOG));
        return DEFAULT_PRICING_CATALOG;
      }
      const parsed = JSON.parse(raw) as PricingCatalog;
      if (typeof parsed?.laborHourlyRate !== 'number') {
        return DEFAULT_PRICING_CATALOG;
      }
      return {
        ...parsed,
        partsDepartmentEmail:
          parsed.partsDepartmentEmail === undefined
            ? DEFAULT_PRICING_CATALOG.partsDepartmentEmail
            : parsed.partsDepartmentEmail,
      };
    } catch {
      return DEFAULT_PRICING_CATALOG;
    }
  },

  save(catalog: PricingCatalog): void {
    try {
      localStorage.setItem(STORAGE_KEYS.CATALOG, JSON.stringify(catalog));
    } catch {
      // ignore
    }
  },
};

export const scheduleNoteRepository = {
  getAll(): TechnicianScheduleNote[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SCHEDULE_NOTES);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as TechnicianScheduleNote[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveAll(notes: TechnicianScheduleNote[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.SCHEDULE_NOTES, JSON.stringify(notes));
    } catch {
      // ignore
    }
  },

  upsert(note: TechnicianScheduleNote): TechnicianScheduleNote[] {
    const current = this.getAll();
    const exists = current.some((item) => item.id === note.id);
    const next = exists
      ? current.map((item) => (item.id === note.id ? note : item))
      : [...current, note];
    this.saveAll(next);
    return next;
  },

  delete(noteId: string): TechnicianScheduleNote[] {
    const next = this.getAll().filter((item) => item.id !== noteId);
    this.saveAll(next);
    return next;
  },
};


