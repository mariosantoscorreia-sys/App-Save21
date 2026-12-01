import { Technician, WorkOrder } from '../types';

export function getOrderTechnicianIds(
  order: Pick<WorkOrder, 'technicianId' | 'additionalTechnicianIds'>
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  if (order.technicianId) {
    seen.add(order.technicianId);
    result.push(order.technicianId);
  }
  for (const id of order.additionalTechnicianIds ?? []) {
    if (id && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export function isTechnicianAssignedToOrder(
  order: Pick<WorkOrder, 'technicianId' | 'additionalTechnicianIds'>,
  technicianId: string
): boolean {
  if (!technicianId) return false;
  return getOrderTechnicianIds(order).includes(technicianId);
}

export function getOrderTechnicians(
  order: Pick<WorkOrder, 'technicianId' | 'additionalTechnicianIds'>,
  technicians: Technician[]
): Technician[] {
  return getOrderTechnicianIds(order)
    .map((id) => technicians.find((t) => t.id === id))
    .filter((t): t is Technician => Boolean(t));
}

export function formatOrderTechniciansLabel(
  order: Pick<WorkOrder, 'technicianId' | 'additionalTechnicianIds'>,
  technicians: Technician[]
): string {
  const assigned = getOrderTechnicians(order, technicians);
  if (assigned.length === 0) return 'Por atribuir';
  return assigned.map((t) => t.name).join(' + ');
}

export function stripTechnicianFromOrder(
  order: WorkOrder,
  deletedTechnicianId: string
): WorkOrder {
  const remaining = getOrderTechnicianIds(order).filter((id) => id !== deletedTechnicianId);
  const [nextPrimary = '', ...nextAdditional] = remaining;
  return {
    ...order,
    technicianId: nextPrimary,
    additionalTechnicianIds: nextAdditional.length > 0 ? nextAdditional : undefined,
  };
}
