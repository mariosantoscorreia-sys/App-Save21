import { WorkOrder } from '../types';

export function isOrderUnscheduled(
  order: Pick<WorkOrder, 'scheduledDate' | 'status'>
): boolean {
  return !order.scheduledDate?.trim() && order.status !== 'Concluído';
}

export function getOrderLocationLabel(order: Pick<WorkOrder, 'customer'>): string {
  const city = order.customer.city.trim();
  if (city) return city;
  const postal = order.customer.postalCode.trim();
  if (postal) return `CP ${postal}`;
  return 'Sem Localidade Definida';
}

export function getOrderLocationKey(order: Pick<WorkOrder, 'customer'>): string {
  const city = order.customer.city.trim().toLowerCase();
  if (city) return `city:${city}`;
  const postal = order.customer.postalCode.trim().toLowerCase();
  if (postal) return `cp:${postal}`;
  return '__sem_localidade__';
}

export function getOrderLocationSortValue(order: Pick<WorkOrder, 'customer'>): string {
  const city = order.customer.city.trim().toLowerCase();
  const postal = order.customer.postalCode.trim().toLowerCase();
  const address = order.customer.address.trim().toLowerCase();
  return `${city || 'zzz'}|${postal}|${address}`;
}

export interface LocationOrderGroup {
  key: string;
  label: string;
  orders: WorkOrder[];
  urgentCount: number;
}

export function groupOrdersByLocation(orders: WorkOrder[]): LocationOrderGroup[] {
  const map = new Map<string, LocationOrderGroup>();

  for (const order of orders) {
    const key = getOrderLocationKey(order);
    const label = getOrderLocationLabel(order);
    const existing = map.get(key);
    if (existing) {
      existing.orders.push(order);
      if (order.priority === 'Urgente') existing.urgentCount += 1;
    } else {
      map.set(key, {
        key,
        label,
        orders: [order],
        urgentCount: order.priority === 'Urgente' ? 1 : 0,
      });
    }
  }

  return Array.from(map.values())
    .map((group) => ({
      ...group,
      orders: group.orders.slice().sort((a, b) => {
        if (a.priority === 'Urgente' && b.priority !== 'Urgente') return -1;
        if (b.priority === 'Urgente' && a.priority !== 'Urgente') return 1;
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      }),
    }))
    .sort((a, b) => {
      if (a.key === '__sem_localidade__' && b.key !== '__sem_localidade__') return 1;
      if (b.key === '__sem_localidade__' && a.key !== '__sem_localidade__') return -1;
      if (a.urgentCount !== b.urgentCount) return b.urgentCount - a.urgentCount;
      if (a.orders.length !== b.orders.length) return b.orders.length - a.orders.length;
      return a.label.localeCompare(b.label, 'pt-PT');
    });
}
