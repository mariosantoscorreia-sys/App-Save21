import { WorkOrder } from '../types';

export interface EquipmentHistoryMatch {
  order: WorkOrder;
  matchReason: 'serial' | 'customer';
}

function normalizeSerial(val?: string): string {
  return (val || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function getEquipmentHistory(
  allOrders: WorkOrder[],
  currentOrder: {
    id?: string;
    serialNumber?: string;
    customerName?: string;
  }
): EquipmentHistoryMatch[] {
  const targetSerial = normalizeSerial(currentOrder.serialNumber);
  const targetCustomer = (currentOrder.customerName || '').trim().toLowerCase();

  const matches: EquipmentHistoryMatch[] = [];

  for (const order of allOrders) {
    if (currentOrder.id && order.id === currentOrder.id) continue;

    const orderSerials = [
      normalizeSerial(order.equipment.serialNumber),
      normalizeSerial(order.report?.confirmedSerialNumber),
      ...(order.report?.reportedEquipments ?? []).map((e) => normalizeSerial(e.serialNumber)),
    ].filter(Boolean);

    if (targetSerial && targetSerial.length >= 4 && orderSerials.includes(targetSerial)) {
      matches.push({ order, matchReason: 'serial' });
      continue;
    }

    if (
      targetCustomer &&
      targetCustomer.length >= 4 &&
      order.customer.name.trim().toLowerCase() === targetCustomer
    ) {
      matches.push({ order, matchReason: 'customer' });
    }
  }

  return matches.sort((a, b) => {
    if (a.matchReason !== b.matchReason) {
      return a.matchReason === 'serial' ? -1 : 1;
    }
    return b.order.scheduledDate.localeCompare(a.order.scheduledDate);
  });
}
