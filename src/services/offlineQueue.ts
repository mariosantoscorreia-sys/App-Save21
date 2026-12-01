import {
  PricingCatalog,
  Technician,
  TechnicianNotification,
  TechnicianScheduleNote,
  WorkOrder,
} from '../types';

export type OfflineMutation =
  | { id: string; createdAt: string; kind: 'order:upsert'; payload: WorkOrder }
  | { id: string; createdAt: string; kind: 'order:delete'; payload: { orderId: string } }
  | { id: string; createdAt: string; kind: 'technician:upsert'; payload: Technician }
  | { id: string; createdAt: string; kind: 'technician:delete'; payload: { technicianId: string } }
  | { id: string; createdAt: string; kind: 'schedule-note:upsert'; payload: TechnicianScheduleNote }
  | { id: string; createdAt: string; kind: 'schedule-note:delete'; payload: { noteId: string } }
  | { id: string; createdAt: string; kind: 'notification:add'; payload: TechnicianNotification }
  | { id: string; createdAt: string; kind: 'catalog:upsert'; payload: PricingCatalog };

const OFFLINE_QUEUE_KEY = 'save21_offline_sync_queue_v1';

export const offlineQueue = {
  getAll(): OfflineMutation[] {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as OfflineMutation[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveAll(items: OfflineMutation[]): void {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
    } catch {
      // ignore quota error
    }
  },

  enqueue(mutation: Omit<OfflineMutation, 'id' | 'createdAt'>): OfflineMutation[] {
    const current = this.getAll();
    const deduped = current.filter((item) => {
      if (item.kind === 'order:upsert' && mutation.kind === 'order:upsert') {
        const mutPayload = (mutation as Extract<OfflineMutation, { kind: 'order:upsert' }>).payload;
        return item.payload.id !== mutPayload.id;
      }
      if (item.kind === 'technician:upsert' && mutation.kind === 'technician:upsert') {
        const mutPayload = (mutation as Extract<OfflineMutation, { kind: 'technician:upsert' }>)
          .payload;
        return item.payload.id !== mutPayload.id;
      }
      if (item.kind === 'catalog:upsert' && mutation.kind === 'catalog:upsert') {
        return false;
      }
      if (item.kind === 'schedule-note:upsert' && mutation.kind === 'schedule-note:upsert') {
        const mutPayload = (
          mutation as Extract<OfflineMutation, { kind: 'schedule-note:upsert' }>
        ).payload;
        return item.payload.id !== mutPayload.id;
      }
      return true;
    });

    const entry: OfflineMutation = {
      ...mutation,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    } as OfflineMutation;

    const next = [...deduped, entry];
    this.saveAll(next);
    return next;
  },

  count(): number {
    return this.getAll().length;
  },

  clear(): void {
    this.saveAll([]);
  },
};
