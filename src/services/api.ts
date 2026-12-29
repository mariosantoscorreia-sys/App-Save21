import {
  AuthSession,
  PricingCatalog,
  PublicManagerProfile,
  Technician,
  TechnicianNotification,
  TechnicianScheduleNote,
  UserRole,
  WorkOrder,
} from '../types';
import { offlineQueue } from './offlineQueue';

export type { PublicManagerProfile };

export interface LoginDirectoryPayload {
  managers: Array<{ id: string; name: string; roleTitle: string }>;
  technicians: Array<{ id: string; name: string }>;
  demoEnabled: boolean;
}

export interface ServerStatePayload {
  technicians: Technician[];
  managers?: PublicManagerProfile[];
  orders: WorkOrder[];
  notifications: TechnicianNotification[];
  scheduleNotes?: TechnicianScheduleNote[];
  catalog?: PricingCatalog;
  updatedAt?: string;
}

export type ServerEvent =
  | { type: 'connected'; clientId: string; timestamp: string }
  | { type: 'technician:upserted'; technician: Technician; sourceClientId?: string }
  | { type: 'technician:deleted'; technicianId: string; sourceClientId?: string }
  | { type: 'manager:upserted'; manager: PublicManagerProfile; sourceClientId?: string }
  | { type: 'manager:deleted'; managerId: string; sourceClientId?: string }
  | { type: 'schedule-note:upserted'; note: TechnicianScheduleNote; sourceClientId?: string }
  | { type: 'schedule-note:deleted'; noteId: string; sourceClientId?: string }
  | { type: 'order:upserted'; order: WorkOrder; sourceClientId?: string }
  | { type: 'order:deleted'; orderId: string; sourceClientId?: string }
  | { type: 'notification:added'; notification: TechnicianNotification; sourceClientId?: string }
  | { type: 'notifications:updated'; notifications: TechnicianNotification[]; sourceClientId?: string }
  | { type: 'catalog:updated'; catalog: PricingCatalog; sourceClientId?: string }
  | { type: 'db:reset'; state: ServerStatePayload; sourceClientId?: string };

export const CLIENT_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `client-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// Token de sessão mantido apenas em memória JavaScript (nunca em localStorage/sessionStorage)
let inMemoryAuthToken: string | null = null;
let unauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedCallback = handler;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const authHeaders: Record<string, string> = inMemoryAuthToken
    ? { Authorization: `Bearer ${inMemoryAuthToken}` }
    : {};

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Id': CLIENT_ID,
      ...authHeaders,
      ...(options?.headers ?? {}),
    },
  });

  if (response.status === 401 && inMemoryAuthToken && !url.startsWith('/api/auth/login')) {
    unauthorizedCallback?.();
  }

  if (!response.ok) {
    let message = `Erro do servidor (${response.status})`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody?.error) message = errBody.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export const serverApi = {
  async getDirectory(): Promise<LoginDirectoryPayload> {
    return requestJson<LoginDirectoryPayload>('/api/auth/directory');
  },

  async getState(): Promise<ServerStatePayload> {
    return requestJson<ServerStatePayload>('/api/state');
  },

  async login(payload: {
    role: UserRole;
    operatorCode?: string;
    managerId?: string;
    technicianId?: string;
    pin?: string;
    isDemo?: boolean;
  }): Promise<{ session: AuthSession; token: string }> {
    const result = await requestJson<{ session: AuthSession; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    inMemoryAuthToken = result.token;
    return result;
  },

  async logout(): Promise<void> {
    try {
      if (inMemoryAuthToken) {
        await requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore network failures on logout
    } finally {
      inMemoryAuthToken = null;
    }
  },

  async downloadBackup(): Promise<void> {
    const authHeaders: Record<string, string> = inMemoryAuthToken
      ? { Authorization: `Bearer ${inMemoryAuthToken}` }
      : {};
    const response = await fetch('/api/backup', {
      method: 'GET',
      headers: {
        'X-Client-Id': CLIENT_ID,
        ...authHeaders,
      },
    });
    if (response.status === 401) {
      unauthorizedCallback?.();
      throw new Error('Sessão expirada. Inicie sessão novamente.');
    }
    if (!response.ok) {
      throw new Error('Não foi possível descarregar a cópia de segurança.');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `save21-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  async updateManagerPin(
    managerId: string,
    currentPin: string,
    newPin: string
  ): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(`/api/managers/${encodeURIComponent(managerId)}/pin`, {
      method: 'PUT',
      body: JSON.stringify({ currentPin, newPin }),
    });
  },

  async upsertManager(manager: {
    id: string;
    name: string;
    roleTitle: string;
    email: string;
    pin?: string;
  }): Promise<{ manager: PublicManagerProfile; managers: PublicManagerProfile[] }> {
    return requestJson<{ manager: PublicManagerProfile; managers: PublicManagerProfile[] }>(
      `/api/managers/${encodeURIComponent(manager.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(manager),
      }
    );
  },

  async deleteManager(
    managerId: string
  ): Promise<{ managers: PublicManagerProfile[] }> {
    return requestJson<{ managers: PublicManagerProfile[] }>(
      `/api/managers/${encodeURIComponent(managerId)}`,
      { method: 'DELETE' }
    );
  },

  async saveCatalog(catalog: PricingCatalog): Promise<{ catalog: PricingCatalog }> {
    return requestJson<{ catalog: PricingCatalog }>('/api/catalog', {
      method: 'PUT',
      body: JSON.stringify(catalog),
    });
  },

  async upsertTechnician(technician: Technician): Promise<{ technicians: Technician[] }> {
    return requestJson<{ technicians: Technician[] }>(
      `/api/technicians/${encodeURIComponent(technician.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(technician),
      }
    );
  },

  async deleteTechnician(
    technicianId: string
  ): Promise<{ technicians: Technician[]; orders: WorkOrder[] }> {
    return requestJson<{ technicians: Technician[]; orders: WorkOrder[] }>(
      `/api/technicians/${encodeURIComponent(technicianId)}`,
      { method: 'DELETE' }
    );
  },

  async upsertWorkOrder(order: WorkOrder): Promise<{ order: WorkOrder; orders: WorkOrder[] }> {
    return requestJson<{ order: WorkOrder; orders: WorkOrder[] }>(
      `/api/work-orders/${encodeURIComponent(order.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(order),
      }
    );
  },

  async deleteWorkOrder(orderId: string): Promise<{ orders: WorkOrder[] }> {
    return requestJson<{ orders: WorkOrder[] }>(
      `/api/work-orders/${encodeURIComponent(orderId)}`,
      { method: 'DELETE' }
    );
  },

  async upsertScheduleNote(
    note: TechnicianScheduleNote
  ): Promise<{ note: TechnicianScheduleNote; scheduleNotes: TechnicianScheduleNote[] }> {
    return requestJson<{ note: TechnicianScheduleNote; scheduleNotes: TechnicianScheduleNote[] }>(
      `/api/schedule-notes/${encodeURIComponent(note.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(note),
      }
    );
  },

  async deleteScheduleNote(
    noteId: string
  ): Promise<{ scheduleNotes: TechnicianScheduleNote[] }> {
    return requestJson<{ scheduleNotes: TechnicianScheduleNote[] }>(
      `/api/schedule-notes/${encodeURIComponent(noteId)}`,
      { method: 'DELETE' }
    );
  },

  async addNotification(
    notification: TechnicianNotification
  ): Promise<{ notifications: TechnicianNotification[] }> {
    return requestJson<{ notifications: TechnicianNotification[] }>('/api/notifications', {
      method: 'POST',
      body: JSON.stringify(notification),
    });
  },

  async markNotificationRead(
    notificationId: string
  ): Promise<{ notifications: TechnicianNotification[] }> {
    return requestJson<{ notifications: TechnicianNotification[] }>(
      `/api/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: 'PATCH' }
    );
  },

  async markAllNotificationsRead(
    technicianId: string
  ): Promise<{ notifications: TechnicianNotification[] }> {
    return requestJson<{ notifications: TechnicianNotification[] }>(
      `/api/notifications/technician/${encodeURIComponent(technicianId)}/read-all`,
      { method: 'PATCH' }
    );
  },

  async markAllManagerNotificationsRead(): Promise<{
    notifications: TechnicianNotification[];
  }> {
    return requestJson<{ notifications: TechnicianNotification[] }>(
      '/api/notifications/manager/read-all',
      { method: 'PATCH' }
    );
  },

  async markOrderNotificationsRead(
    technicianId: string,
    orderId: string
  ): Promise<{ notifications: TechnicianNotification[] }> {
    return requestJson<{ notifications: TechnicianNotification[] }>(
      `/api/notifications/technician/${encodeURIComponent(
        technicianId
      )}/order/${encodeURIComponent(orderId)}/read`,
      { method: 'PATCH' }
    );
  },

  async resetDemo(): Promise<ServerStatePayload> {
    return requestJson<ServerStatePayload>('/api/demo/reset', {
      method: 'POST',
    });
  },

  async flushOfflineQueue(): Promise<number> {
    if (!inMemoryAuthToken) return 0;
    const queue = offlineQueue.getAll();
    if (queue.length === 0) return 0;

    const remaining = [...queue];
    let syncedCount = 0;

    while (remaining.length > 0) {
      const next = remaining[0];
      try {
        if (next.kind === 'order:upsert') {
          await this.upsertWorkOrder(next.payload);
        } else if (next.kind === 'order:delete') {
          await this.deleteWorkOrder(next.payload.orderId);
        } else if (next.kind === 'technician:upsert') {
          await this.upsertTechnician(next.payload);
        } else if (next.kind === 'technician:delete') {
          await this.deleteTechnician(next.payload.technicianId);
        } else if (next.kind === 'schedule-note:upsert') {
          await this.upsertScheduleNote(next.payload);
        } else if (next.kind === 'schedule-note:delete') {
          await this.deleteScheduleNote(next.payload.noteId);
        } else if (next.kind === 'notification:add') {
          await this.addNotification(next.payload);
        } else if (next.kind === 'catalog:upsert') {
          await this.saveCatalog(next.payload);
        }
        remaining.shift();
        syncedCount += 1;
        offlineQueue.saveAll(remaining);
      } catch {
        break;
      }
    }

    return syncedCount;
  },

  subscribeEvents(
    onEvent: (event: ServerEvent) => void,
    onReconnect?: () => void
  ): () => void {
    let disposed = false;
    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let reconnectAttempt = 0;
    let hasConnectedOnce = false;

    const clearReconnectTimer = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposed || !inMemoryAuthToken || reconnectTimer !== null) return;
      const delayMs = Math.min(20_000, 1_500 * Math.pow(2, reconnectAttempt));
      reconnectAttempt = Math.min(reconnectAttempt + 1, 4);
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, delayMs);
    };

    const connect = async () => {
      if (disposed || !inMemoryAuthToken) return;
      clearReconnectTimer();
      source?.close();
      source = null;

      try {
        const { ticket } = await requestJson<{ ticket: string }>('/api/auth/sse-ticket', {
          method: 'POST',
        });
        if (disposed || !inMemoryAuthToken) return;

        const nextSource = new EventSource(
          `/api/events?clientId=${encodeURIComponent(CLIENT_ID)}&ticket=${encodeURIComponent(
            ticket
          )}`
        );
        source = nextSource;

        nextSource.onopen = () => {
          reconnectAttempt = 0;
          if (hasConnectedOnce && onReconnect) {
            onReconnect();
          }
          hasConnectedOnce = true;
        };

        nextSource.onmessage = (msg) => {
          try {
            const parsed = JSON.parse(msg.data) as ServerEvent;
            onEvent(parsed);
          } catch {
            // ignore malformed heartbeat/message
          }
        };

        nextSource.onerror = () => {
          if (source !== nextSource) return;
          // Fecha a ligação para não reutilizar o ticket de utilização única já consumido
          nextSource.close();
          source = null;
          scheduleReconnect();
        };
      } catch {
        // Sem rede ou erro temporário; tenta obter novo ticket automaticamente
        scheduleReconnect();
      }
    };

    void connect();

    return () => {
      disposed = true;
      clearReconnectTimer();
      source?.close();
      source = null;
    };
  },
};
