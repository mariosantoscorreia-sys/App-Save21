import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, History, Mail, MapPin, Package, Plus, Save, Send, Trash2, UserPlus, X } from 'lucide-react';
import {
  BRANDS,
  Brand,
  CustomerInfo,
  EQUIPMENT_TYPES,
  EquipmentType,
  ORDER_STATUSES,
  OrderPriority,
  OrderStatus,
  REQUESTED_PART_STATUSES,
  RequestedPartStatus,
  SERVICE_TYPES,
  SchedulePeriod,
  ServiceType,
  Technician,
  TechnicianScheduleNote,
  WorkOrder,
  WorkOrderRequestedPart,
} from '../types';
import { PORTUGAL_DISTRICT_NAMES } from '../data/portugalLocations';
import { getEquipmentHistory } from '../utils/equipmentHistory';
import {
  CustomerScheduleEmailPayload,
  PartsEmailPayload,
  buildCustomerScheduleEmailData,
  buildPartsDepartmentEmailData,
  triggerMailto,
} from '../utils/exports';
import { formatDatePt } from '../utils/formatters';
import { getTechnicianScheduleConflicts } from '../utils/scheduleConflicts';
import {
  formatLocationLabel,
  getLocationSuggestions,
  inferDistrictFromCity,
  normalizeDistrictName,
} from '../utils/scheduling';
import { formatOrderTechniciansLabel } from '../utils/technicians';

interface WorkOrderFormModalProps {
  initialOrder?: WorkOrder;
  duplicateFrom?: WorkOrder;
  presetSlot?: {
    technicianId?: string;
    scheduledDate?: string;
    scheduledPeriod?: SchedulePeriod;
  };
  allOrders?: WorkOrder[];
  scheduleNotes?: TechnicianScheduleNote[];
  nextOrderNumber: string;
  technicians: Technician[];
  partsDepartmentEmail?: string;
  onSavePartsDepartmentEmail?: (email: string) => void;
  onPartsEmailReady?: (payload: PartsEmailPayload) => void;
  onCustomerEmailReady?: (payload: CustomerScheduleEmailPayload) => void;
  onSave: (order: WorkOrder) => void;
  onDelete?: (orderId: string) => void;
  onClose: () => void;
}

export const WorkOrderFormModal: React.FC<WorkOrderFormModalProps> = ({
  initialOrder,
  duplicateFrom,
  presetSlot,
  allOrders = [],
  scheduleNotes = [],
  nextOrderNumber,
  technicians,
  partsDepartmentEmail = '',
  onSavePartsDepartmentEmail,
  onPartsEmailReady,
  onCustomerEmailReady,
  onSave,
  onDelete,
  onClose,
}) => {
  const isEditing = Boolean(initialOrder);
  const seedOrder = initialOrder ?? duplicateFrom;
  const today = new Date().toISOString().split('T')[0];
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [processRef, setProcessRef] = useState(() => {
    if (initialOrder?.processRef) return initialOrder.processRef;
    const year = new Date().getFullYear();
    let maxSeq = 0;
    for (const o of allOrders) {
      const match = o.processRef.match(/(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
      }
    }
    return `PROC-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
  });
  const [priority, setPriority] = useState<OrderPriority>(seedOrder?.priority ?? 'Normal');
  const [serviceType, setServiceType] = useState<ServiceType>(
    seedOrder?.serviceType ?? 'Em Garantia'
  );
  const [status, setStatus] = useState<OrderStatus>(
    initialOrder?.status ?? (presetSlot?.technicianId ? 'Agendado' : 'Novo')
  );

  const [customerName, setCustomerName] = useState(seedOrder?.customer.name ?? '');
  const [address, setAddress] = useState(seedOrder?.customer.address ?? '');
  const [postalCode, setPostalCode] = useState(seedOrder?.customer.postalCode ?? '');
  const [district, setDistrict] = useState(
    seedOrder
      ? normalizeDistrictName(seedOrder.customer.district) ||
          inferDistrictFromCity(seedOrder.customer.city, seedOrder.customer.postalCode)
      : ''
  );
  const [city, setCity] = useState(seedOrder?.customer.city ?? '');
  const [phone, setPhone] = useState(seedOrder?.customer.phone ?? '');
  const [email, setEmail] = useState(seedOrder?.customer.email ?? '');
  const [siteContact, setSiteContact] = useState(seedOrder?.customer.siteContact ?? '');

  const initialBrand = seedOrder?.equipment.brand ?? 'Haier';
  const isInitialKnownBrand = (BRANDS as readonly string[]).includes(initialBrand);
  const [brand, setBrand] = useState<string>(isInitialKnownBrand ? initialBrand : 'Outra');
  const [customBrand, setCustomBrand] = useState<string>(
    isInitialKnownBrand ? '' : initialBrand
  );
  const initialEquipmentType = seedOrder?.equipment.type ?? 'Split/Multisplit';
  const isInitialKnownEquipmentType = (EQUIPMENT_TYPES as readonly string[]).includes(
    initialEquipmentType
  );
  const [equipmentType, setEquipmentType] = useState<string>(
    isInitialKnownEquipmentType ? initialEquipmentType : 'Outra'
  );
  const [customEquipmentType, setCustomEquipmentType] = useState<string>(
    isInitialKnownEquipmentType ? '' : initialEquipmentType
  );
  const [indoorModel, setIndoorModel] = useState(seedOrder?.equipment.indoorModel ?? '');
  const [outdoorModel, setOutdoorModel] = useState(seedOrder?.equipment.outdoorModel ?? '');
  const [serialNumber, setSerialNumber] = useState(seedOrder?.equipment.serialNumber ?? '');
  const [purchaseDate, setPurchaseDate] = useState(seedOrder?.equipment.purchaseDate ?? '');

  const [reportedFault, setReportedFault] = useState(seedOrder?.reportedFault ?? '');
  const [reportedErrorCode, setReportedErrorCode] = useState(
    seedOrder?.reportedErrorCode ?? ''
  );

  const [isUnscheduled, setIsUnscheduled] = useState<boolean>(() => {
    if (initialOrder) return !initialOrder.scheduledDate;
    if (presetSlot?.scheduledDate || presetSlot?.technicianId) return false;
    return true;
  });
  const [technicianId, setTechnicianId] = useState(
    initialOrder?.technicianId ?? presetSlot?.technicianId ?? ''
  );
  const [additionalTechnicianIds, setAdditionalTechnicianIds] = useState<string[]>(
    initialOrder?.additionalTechnicianIds ?? []
  );
  const [scheduledDate, setScheduledDate] = useState(
    initialOrder?.scheduledDate || presetSlot?.scheduledDate || today
  );
  const [scheduledPeriod, setScheduledPeriod] = useState<SchedulePeriod>(
    initialOrder?.scheduledPeriod ?? presetSlot?.scheduledPeriod ?? 'Manhã'
  );
  const [requestedParts, setRequestedParts] = useState<WorkOrderRequestedPart[]>(
    initialOrder?.requestedParts ?? []
  );
  const [deptEmail, setDeptEmail] = useState<string>(partsDepartmentEmail);
  const [editingDeptEmail, setEditingDeptEmail] = useState<boolean>(false);
  const [partsError, setPartsError] = useState<string>('');
  const [inlineEmailPayload, setInlineEmailPayload] = useState<PartsEmailPayload | null>(null);
  const [inlineCustomerEmailPayload, setInlineCustomerEmailPayload] =
    useState<CustomerScheduleEmailPayload | null>(null);
  const [allowConflictOverride, setAllowConflictOverride] = useState(false);
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);
  const [showCitySuggestions, setShowCitySuggestions] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const assignedTechnicianIds = useMemo(() => {
    if (isUnscheduled) return [];
    const ids: string[] = [];
    if (technicianId) ids.push(technicianId);
    for (const id of additionalTechnicianIds) {
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids;
  }, [isUnscheduled, technicianId, additionalTechnicianIds]);

  const scheduleConflictEntries = useMemo(() => {
    if (isUnscheduled || status === 'Concluído' || !scheduledDate) return [];
    const entries: Array<{ techName: string; note: (typeof scheduleNotes)[number] }> = [];
    for (const tid of assignedTechnicianIds) {
      const techObj = technicians.find((t) => t.id === tid);
      const conflicts = getTechnicianScheduleConflicts(
        scheduleNotes,
        tid,
        scheduledDate,
        scheduledPeriod
      );
      for (const note of conflicts) {
        entries.push({ techName: techObj?.name ?? 'Técnico', note });
      }
    }
    return entries;
  }, [scheduleNotes, assignedTechnicianIds, technicians, scheduledDate, scheduledPeriod, status]);

  const historyMatches = useMemo(
    () =>
      getEquipmentHistory(allOrders, {
        id: initialOrder?.id,
        serialNumber,
        customerName,
      }),
    [allOrders, initialOrder?.id, serialNumber, customerName]
  );

  const existingCustomers = useMemo(() => {
    const map = new Map<string, CustomerInfo>();
    for (const o of allOrders) {
      const key = o.customer.name.trim().toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, o.customer);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-PT'));
  }, [allOrders]);

  const customerSuggestions = useMemo(() => {
    const q = customerName.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    return existingCustomers
      .filter((c) => {
        const nameMatch = c.name.toLowerCase().includes(q);
        const cityMatch = c.city.toLowerCase().includes(q);
        const phoneMatch = c.phone.toLowerCase().includes(q);
        return (nameMatch || cityMatch || phoneMatch) && c.name.trim().toLowerCase() !== q;
      })
      .slice(0, 6);
  }, [existingCustomers, customerName]);

  const citySuggestions = useMemo(
    () => getLocationSuggestions(allOrders, city, district, 20),
    [allOrders, city, district]
  );

  const knownEquipmentsForCustomer = useMemo(() => {
    const targetCustomer = customerName.trim().toLowerCase();
    if (!targetCustomer) return [];
    const seen = new Set<string>();
    const results: Array<{
      orderNumber: string;
      scheduledDate: string;
      equipment: WorkOrder['equipment'];
    }> = [];
    const sorted = [...allOrders].sort((a, b) =>
      (b.scheduledDate || b.createdAt).localeCompare(a.scheduledDate || a.createdAt)
    );
    for (const o of sorted) {
      if (o.id === initialOrder?.id) continue;
      if (o.customer.name.trim().toLowerCase() !== targetCustomer) continue;
      const eq = o.equipment;
      const sig = [
        eq.brand.trim().toLowerCase(),
        eq.type.trim().toLowerCase(),
        eq.indoorModel.trim().toLowerCase(),
        eq.outdoorModel.trim().toLowerCase(),
        eq.serialNumber.trim().toLowerCase(),
      ].join('|');
      if (seen.has(sig)) continue;
      seen.add(sig);
      results.push({
        orderNumber: o.orderNumber,
        scheduledDate: o.scheduledDate,
        equipment: eq,
      });
    }
    return results.slice(0, 5);
  }, [allOrders, customerName, initialOrder?.id]);

  const serialLookupMatch = useMemo(() => {
    const sn = serialNumber.trim().toLowerCase();
    if (sn.length < 4) return null;
    const sorted = [...allOrders].sort((a, b) =>
      (b.scheduledDate || b.createdAt).localeCompare(a.scheduledDate || a.createdAt)
    );
    return (
      sorted.find(
        (o) => o.id !== initialOrder?.id && o.equipment.serialNumber.trim().toLowerCase() === sn
      ) ?? null
    );
  }, [allOrders, serialNumber, initialOrder?.id]);

  const applyKnownCustomer = (match: CustomerInfo) => {
    setCustomerName(match.name);
    setAddress(match.address);
    setPostalCode(match.postalCode);
    setDistrict(
      normalizeDistrictName(match.district) ||
        inferDistrictFromCity(match.city, match.postalCode)
    );
    setCity(match.city);
    setPhone(match.phone);
    setEmail(match.email);
    setSiteContact(match.siteContact);
    setShowCustomerSuggestions(false);
  };

  const applyKnownEquipment = (eq: WorkOrder['equipment']) => {
    if ((BRANDS as readonly string[]).includes(eq.brand)) {
      setBrand(eq.brand);
      setCustomBrand('');
    } else {
      setBrand('Outra');
      setCustomBrand(eq.brand);
    }
    if ((EQUIPMENT_TYPES as readonly string[]).includes(eq.type)) {
      setEquipmentType(eq.type);
      setCustomEquipmentType('');
    } else {
      setEquipmentType('Outra');
      setCustomEquipmentType(eq.type);
    }
    setIndoorModel(eq.indoorModel);
    setOutdoorModel(eq.outdoorModel);
    if (eq.serialNumber) setSerialNumber(eq.serialNumber);
    if (eq.purchaseDate) setPurchaseDate(eq.purchaseDate);
  };

  const handleSelectExistingCustomer = (customerKey: string) => {
    if (!customerKey) return;
    const match = existingCustomers.find((c) => c.name === customerKey);
    if (!match) return;
    applyKnownCustomer(match);
  };

  const handleToggleUnscheduled = (nextUnscheduled: boolean) => {
    setIsUnscheduled(nextUnscheduled);
    setAllowConflictOverride(false);
    setErrorMsg('');
    if (nextUnscheduled) {
      setTechnicianId('');
      setAdditionalTechnicianIds([]);
      setInlineCustomerEmailPayload(null);
      if (status === 'Agendado') {
        setStatus('Novo');
      }
    } else {
      if (!scheduledDate) {
        setScheduledDate(today);
      }
      if (technicianId && status === 'Novo') {
        setStatus('Agendado');
      }
    }
  };

  const handleTechnicianChange = (nextTechId: string) => {
    setTechnicianId(nextTechId);
    if (nextTechId) {
      setIsUnscheduled(false);
      setAdditionalTechnicianIds((prev) => prev.filter((id) => id !== nextTechId));
    }
    setAllowConflictOverride(false);
    setErrorMsg('');
    if (nextTechId && status === 'Novo') {
      setStatus('Agendado');
    }
  };

  const handleAddAdditionalTechnician = (extraTechId: string) => {
    if (!extraTechId) return;
    if (!technicianId) {
      handleTechnicianChange(extraTechId);
      return;
    }
    if (extraTechId === technicianId || additionalTechnicianIds.includes(extraTechId)) return;
    setAdditionalTechnicianIds((prev) => [...prev, extraTechId]);
    setAllowConflictOverride(false);
    setErrorMsg('');
  };

  const handleRemoveAdditionalTechnician = (extraTechId: string) => {
    setAdditionalTechnicianIds((prev) => prev.filter((id) => id !== extraTechId));
    setAllowConflictOverride(false);
    setErrorMsg('');
  };

  const handleAddRequestedPart = () => {
    const year = new Date().getFullYear();
    let maxSeq = 0;
    for (const o of allOrders) {
      for (const p of o.requestedParts ?? []) {
        const match = p.requisitionNumber.match(/(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
        }
      }
    }
    for (const p of requestedParts) {
      const match = p.requisitionNumber.match(/(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
      }
    }
    const nextReq = `REQ-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
    setRequestedParts((prev) => [
      ...prev,
      {
        id: `reqp-${Date.now()}-${prev.length}`,
        requisitionNumber: nextReq,
        description: '',
        manufacturerRef: '',
        quantity: 1,
        status: 'Pedida ao Dept. Peças',
        updatedAt: new Date().toISOString(),
      },
    ]);
  };

  const handleUpdateRequestedPart = (
    partId: string,
    patch: Partial<WorkOrderRequestedPart>
  ) => {
    const now = new Date().toISOString();
    setRequestedParts((prev) =>
      prev.map((p) => (p.id === partId ? { ...p, ...patch, updatedAt: now } : p))
    );
  };

  const handleRemoveRequestedPart = (partId: string) => {
    setRequestedParts((prev) => prev.filter((p) => p.id !== partId));
  };

  const buildValidatedOrder = (): WorkOrder | null => {
    const resolvedBrand = brand === 'Outra' ? customBrand.trim() : brand;
    const resolvedEquipmentType =
      equipmentType === 'Outra' ? customEquipmentType.trim() : equipmentType;
    if (
      !processRef.trim() ||
      !customerName.trim() ||
      !address.trim() ||
      !phone.trim() ||
      !reportedFault.trim() ||
      !resolvedBrand ||
      !resolvedEquipmentType
    ) {
      setErrorMsg(
        'Preencha os campos obrigatórios: Ref. Processo, Cliente, Morada, Telemóvel, Marca, Tipo de Equipamento e Avaria.'
      );
      return null;
    }
    if (!isUnscheduled && !scheduledDate.trim()) {
      setErrorMsg(
        'Indique a data agendada na Secção 4 ou selecione «Ainda sem agendamento (Por agendar)».'
      );
      return null;
    }
    if (scheduleConflictEntries.length > 0 && !allowConflictOverride) {
      const first = scheduleConflictEntries[0];
      setErrorMsg(
        `Atenção: ${first.techName} tem ${first.note.type} ("${first.note.title}") em ${formatDatePt(
          scheduledDate
        )}. Selecione outro técnico/data ou confirme explicitamente a exceção na Secção 4.`
      );
      return null;
    }

    const now = new Date().toISOString();
    const cleanedParts = requestedParts
      .filter((p) => p.description.trim() !== '' || p.manufacturerRef.trim() !== '')
      .map((p) => ({
        ...p,
        requisitionNumber: p.requisitionNumber.trim(),
        description: p.description.trim() || p.manufacturerRef.trim(),
        manufacturerRef: p.manufacturerRef.trim(),
        status:
          (p.status as string) === 'Por Pedir'
            ? ('Pedida ao Dept. Peças' as RequestedPartStatus)
            : p.status,
        notes: p.notes?.trim() || undefined,
      }));

    const resolvedStatus: OrderStatus = isUnscheduled && status === 'Agendado' ? 'Novo' : status;

    const cleanCity = formatLocationLabel(city);
    const cleanPostalCode = postalCode.trim();
    const resolvedDistrict =
      normalizeDistrictName(district) || inferDistrictFromCity(cleanCity, cleanPostalCode);

    const order: WorkOrder = {
      id: initialOrder?.id ?? `ot-${Date.now()}`,
      orderNumber: initialOrder?.orderNumber ?? nextOrderNumber,
      processRef: processRef.trim(),
      status: resolvedStatus,
      priority,
      serviceType,
      customer: {
        name: customerName.trim(),
        address: address.trim(),
        postalCode: cleanPostalCode,
        district: resolvedDistrict || undefined,
        city: cleanCity,
        phone: phone.trim(),
        email: email.trim(),
        siteContact: siteContact.trim(),
      },
      equipment: {
        brand: resolvedBrand as Brand,
        type: resolvedEquipmentType as EquipmentType,
        indoorModel: indoorModel.trim(),
        outdoorModel: outdoorModel.trim(),
        serialNumber: serialNumber.trim(),
        purchaseDate,
      },
      reportedFault: reportedFault.trim(),
      reportedErrorCode: reportedErrorCode.trim(),
      technicianId: isUnscheduled ? '' : technicianId,
      additionalTechnicianIds:
        !isUnscheduled && additionalTechnicianIds.length > 0
          ? additionalTechnicianIds
          : undefined,
      scheduledDate: isUnscheduled ? '' : scheduledDate,
      scheduledPeriod,
      createdAt: initialOrder?.createdAt ?? now,
      updatedAt: now,
      createdBy: initialOrder?.createdBy,
      lastModifiedBy: initialOrder?.lastModifiedBy,
      requestedParts: cleanedParts.length > 0 ? cleanedParts : undefined,
      report: initialOrder?.report,
      billing: initialOrder?.billing,
    };

    return order;
  };

  const commitPartsDeptEmail = (): string => {
    const trimmed = deptEmail.trim();
    if (trimmed !== partsDepartmentEmail && onSavePartsDepartmentEmail) {
      onSavePartsDepartmentEmail(trimmed);
    }
    return trimmed;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    commitPartsDeptEmail();
    const order = buildValidatedOrder();
    if (!order) return;
    onSave(order);
  };

  const handleSendPartsEmailOnly = () => {
    const validParts = requestedParts.filter(
      (p) => p.description.trim() !== '' || p.manufacturerRef.trim() !== ''
    );
    if (validParts.length === 0) {
      const msg =
        'Indique a descrição ou referência da peça antes de enviar ao Departamento de Peças.';
      setPartsError(msg);
      setErrorMsg(msg);
      return;
    }
    setPartsError('');
    setErrorMsg('');
    const recipient = commitPartsDeptEmail();
    const now = new Date().toISOString();

    const resolvedBrand = brand === 'Outra' ? customBrand.trim() || 'AVAC' : brand;
    const resolvedEquipmentType =
      equipmentType === 'Outra' ? customEquipmentType.trim() || 'AVAC' : equipmentType;
    const draftOrder: WorkOrder = {
      id: initialOrder?.id ?? `ot-${Date.now()}`,
      orderNumber: initialOrder?.orderNumber ?? nextOrderNumber,
      processRef: processRef.trim() || 'S/ Ref.',
      status,
      priority,
      serviceType,
      customer: {
        name: customerName.trim() || 'Cliente por definir',
        address: address.trim(),
        postalCode: postalCode.trim(),
        city: city.trim(),
        phone: phone.trim(),
        email: email.trim(),
        siteContact: siteContact.trim(),
      },
      equipment: {
        brand: resolvedBrand as Brand,
        type: resolvedEquipmentType as EquipmentType,
        indoorModel: indoorModel.trim(),
        outdoorModel: outdoorModel.trim(),
        serialNumber: serialNumber.trim(),
        purchaseDate,
      },
      reportedFault: reportedFault.trim(),
      reportedErrorCode: reportedErrorCode.trim(),
      technicianId,
      additionalTechnicianIds:
        additionalTechnicianIds.length > 0 ? additionalTechnicianIds : undefined,
      scheduledDate,
      scheduledPeriod,
      createdAt: initialOrder?.createdAt ?? now,
      updatedAt: now,
      requestedParts: validParts.map((p) => ({
        ...p,
        requisitionNumber: p.requisitionNumber.trim(),
        description: p.description.trim() || p.manufacturerRef.trim(),
        manufacturerRef: p.manufacturerRef.trim(),
      })),
    };

    const partsToSend = (draftOrder.requestedParts ?? []).filter(
      (p) => p.status !== 'Aplicada na OT' && p.status !== 'Devolvida ao Dept. Peças'
    );
    const listForEmail = partsToSend.length > 0 ? partsToSend : draftOrder.requestedParts ?? [];
    const hasReturnsOnly = listForEmail.every((p) => p.status === 'Para Devolver ao Dept. Peças');
    const technicianLabel = formatOrderTechniciansLabel(draftOrder, technicians);
    const payload = buildPartsDepartmentEmailData(
      listForEmail.map((part) => ({ order: draftOrder, part, technicianLabel })),
      hasReturnsOnly ? 'return' : 'request',
      recipient
    );
    triggerMailto(payload.mailtoUrl);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(payload.body).catch(() => undefined);
    }
    setInlineEmailPayload(payload);
    onPartsEmailReady?.(payload);
  };

  const handleSendCustomerScheduleEmail = () => {
    const now = new Date().toISOString();
    const resolvedBrand = brand === 'Outra' ? customBrand.trim() || 'AVAC' : brand;
    const resolvedEquipmentType =
      equipmentType === 'Outra' ? customEquipmentType.trim() || 'AVAC' : equipmentType;

    const draftOrder: WorkOrder = {
      id: initialOrder?.id ?? `ot-${Date.now()}`,
      orderNumber: initialOrder?.orderNumber ?? nextOrderNumber,
      processRef: processRef.trim() || 'S/ Ref.',
      status,
      priority,
      serviceType,
      customer: {
        name: customerName.trim() || 'Cliente',
        address: address.trim(),
        postalCode: postalCode.trim(),
        city: city.trim(),
        phone: phone.trim(),
        email: email.trim(),
        siteContact: siteContact.trim(),
      },
      equipment: {
        brand: resolvedBrand as Brand,
        type: resolvedEquipmentType as EquipmentType,
        indoorModel: indoorModel.trim(),
        outdoorModel: outdoorModel.trim(),
        serialNumber: serialNumber.trim(),
        purchaseDate,
      },
      reportedFault: reportedFault.trim(),
      reportedErrorCode: reportedErrorCode.trim(),
      technicianId,
      additionalTechnicianIds:
        additionalTechnicianIds.length > 0 ? additionalTechnicianIds : undefined,
      scheduledDate,
      scheduledPeriod,
      createdAt: initialOrder?.createdAt ?? now,
      updatedAt: now,
    };

    const payload = buildCustomerScheduleEmailData(draftOrder, technicians);
    triggerMailto(payload.mailtoUrl);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(payload.body).catch(() => undefined);
    }
    setInlineCustomerEmailPayload(payload);
    onCustomerEmailReady?.(payload);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ot-modal-title"
    >
      <div className="w-full sm:max-w-4xl max-h-[94vh] bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl flex flex-col overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div>
            <h2 id="ot-modal-title" className="text-lg font-bold text-slate-900">
              {isEditing
                ? `Editar Ordem de Trabalho · ${initialOrder?.orderNumber}`
                : duplicateFrom
                  ? `Nova OT (Duplicada de ${duplicateFrom.orderNumber}) · ${nextOrderNumber}`
                  : `Novo Pedido de Assistência · ${nextOrderNumber}`}
            </h2>
            <p className="text-xs text-slate-500">
              Registo de receção e agendamento Save21
              {isEditing && initialOrder?.createdBy && (
                <>
                  {' '}
                  · Criada por:{' '}
                  <strong className="font-semibold text-slate-700">
                    {initialOrder.createdBy}
                  </strong>
                </>
              )}
              {isEditing &&
                initialOrder?.lastModifiedBy &&
                initialOrder.lastModifiedBy !== initialOrder.createdBy && (
                  <> · Última edição: {initialOrder.lastModifiedBy}</>
                )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar formulário"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo com scroll */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          {historyMatches.length > 0 && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#164E87]">
                <History className="h-4 w-4 text-[#164E87] shrink-0" />
                Histórico Encontrado ({historyMatches.length} intervenção/ões anterior(es))
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {historyMatches.slice(0, 5).map(({ order: prevOrder, matchReason }) => {
                  const appliedParts = [
                    ...(prevOrder.report?.sparesIndoor ?? []),
                    ...(prevOrder.report?.sparesOutdoor ?? []),
                    ...(prevOrder.requestedParts ?? [])
                      .filter((p) => p.status === 'Aplicada na OT')
                      .map((p) => `${p.description}${p.manufacturerRef ? ` (${p.manufacturerRef})` : ''}`),
                  ];
                  return (
                    <div
                      key={prevOrder.id}
                      className="rounded-lg bg-white border border-blue-100 px-3 py-2 text-xs text-slate-700 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold text-[#164E87]">
                            {prevOrder.orderNumber}
                          </span>{' '}
                          · {formatDatePt(prevOrder.scheduledDate)} ·{' '}
                          <span className="font-medium">
                            {prevOrder.equipment.brand} {prevOrder.equipment.type}
                          </span>
                          {prevOrder.equipment.serialNumber && (
                            <span className="font-mono text-[11px] text-slate-500">
                              {' '}
                              (S/N: {prevOrder.equipment.serialNumber})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {prevOrder.report?.outcome && (
                            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {prevOrder.report.outcome}
                            </span>
                          )}
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#164E87]">
                            {matchReason === 'serial' ? 'Mesmo Nº Série' : 'Mesmo Cliente'}
                          </span>
                        </div>
                      </div>
                      {prevOrder.report?.technicalNotes && (
                        <p className="text-[11px] text-slate-600 leading-snug">
                          {prevOrder.report.technicalNotes.slice(0, 120)}
                          {prevOrder.report.technicalNotes.length > 120 ? '...' : ''}
                        </p>
                      )}
                      {appliedParts.length > 0 && (
                        <p className="text-[11px] text-indigo-800">
                          <span className="font-semibold">Peças aplicadas:</span>{' '}
                          {appliedParts.join(', ')}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Secção 1: Enquadramento do Processo */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#164E87] border-b border-slate-200 pb-1.5">
              1. Processo e Tipo de Atendimento
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nº Processo / Referência *
                </label>
                <input
                  type="text"
                  required
                  value={processRef}
                  onChange={(e) => setProcessRef(e.target.value)}
                  placeholder="PROC-2026-04250"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tipo de Atendimento
                </label>
                <select
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value as ServiceType)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                >
                  {SERVICE_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Prioridade
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as OrderPriority)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                >
                  <option value="Normal">Normal</option>
                  <option value="Urgente">Urgente</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Estado da OT
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OrderStatus)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Secção 2: Cliente Final / Obra */}
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#164E87]">
                2. Dados do Cliente Final / Obra
              </h3>
              {!isEditing && existingCustomers.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  <select
                    aria-label="Preencher com cliente existente"
                    defaultValue=""
                    onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                    className="min-h-[34px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:border-[#164E87] focus:outline-none"
                  >
                    <option value="">Preencher com cliente existente...</option>
                    {existingCustomers.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.city || c.phone})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2 relative">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome do Cliente / Obra *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onFocus={() => setShowCustomerSuggestions(true)}
                  onBlur={() => {
                    window.setTimeout(() => setShowCustomerSuggestions(false), 160);
                  }}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    setShowCustomerSuggestions(true);
                  }}
                  placeholder="Ex: Hotel Miramar Atlântico, S.A. (comece a escrever para sugerir cliente)"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
                {showCustomerSuggestions && customerSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
                    <div className="bg-slate-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      Clientes anteriores encontrados — clique para preencher
                    </div>
                    {customerSuggestions.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          applyKnownCustomer(c);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 flex items-center justify-between gap-2 border-b border-slate-100 last:border-b-0 cursor-pointer"
                      >
                        <span className="font-semibold text-slate-900 truncate">{c.name}</span>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {[c.city, c.phone].filter(Boolean).join(' · ')}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pessoa de Contacto no Local
                </label>
                <input
                  type="text"
                  value={siteContact}
                  onChange={(e) => setSiteContact(e.target.value)}
                  placeholder="Ex: Eng. Henrique Tavares"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Morada da Obra *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Rua / Avenida, nº e andar"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Código Postal
                </label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => {
                    const nextCp = e.target.value;
                    setPostalCode(nextCp);
                    if (!district) {
                      const inferred = inferDistrictFromCity(city, nextCp);
                      if (inferred) setDistrict(inferred);
                    }
                  }}
                  placeholder="0000-000"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Zona (Distrito)
                </label>
                <select
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setShowCitySuggestions(true);
                  }}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                >
                  <option value="">Selecionar distrito / zona...</option>
                  {PORTUGAL_DISTRICT_NAMES.map((dName) => (
                    <option key={dName} value={dName}>
                      {dName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Localidade (Terra)
                </label>
                <input
                  type="text"
                  value={city}
                  autoComplete="off"
                  onFocus={() => setShowCitySuggestions(true)}
                  onBlur={() => {
                    window.setTimeout(() => setShowCitySuggestions(false), 160);
                  }}
                  onChange={(e) => {
                    const nextCity = e.target.value;
                    setCity(nextCity);
                    setShowCitySuggestions(true);
                    if (!district) {
                      const inferred = inferDistrictFromCity(nextCity, postalCode);
                      if (inferred) setDistrict(inferred);
                    }
                  }}
                  placeholder={
                    district
                      ? `Terras de ${district}...`
                      : 'Ex: Almada, Sintra, Braga...'
                  }
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
                {showCitySuggestions && citySuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
                    <div className="bg-slate-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      {district
                        ? `Terras do distrito de ${district}`
                        : 'Localidades por distrito'}
                    </div>
                    <div className="max-h-60 overflow-y-auto">
                      {citySuggestions.map((item) => (
                        <button
                          key={`${item.district}-${item.normalizedKey}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setCity(item.label);
                            if (item.district) {
                              setDistrict(item.district);
                            }
                            setShowCitySuggestions(false);
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 flex items-center justify-between gap-2 border-b border-slate-100 last:border-b-0 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 min-w-0">
                            <MapPin className="h-3.5 w-3.5 text-[#164E87] shrink-0" />
                            <span className="truncate">{item.label}</span>
                            {!district && item.district && (
                              <span className="text-[10px] font-normal text-slate-500 truncate">
                                ({item.district})
                              </span>
                            )}
                          </span>
                          {item.isUsedInOrders ? (
                            <span className="text-[11px] font-medium text-[#164E87] shrink-0 tabular-nums">
                              {item.totalOrders} {item.totalOrders === 1 ? 'OT' : 'OTs'}
                              {item.unscheduledOrders > 0
                                ? ` · ${item.unscheduledOrders} p/ agendar`
                                : ''}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {district ? district : item.district}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Telemóvel / Telefone *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="912 345 678"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="cliente@empresa.pt"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>
            </div>
          </section>

          {/* Secção 3: Dados do Equipamento */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#164E87] border-b border-slate-200 pb-1.5">
              3. Dados do Equipamento AVAC
            </h3>
            {knownEquipmentsForCustomer.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
                <p className="text-[11px] font-bold text-slate-700">
                  Equipamentos já registados para este cliente (clique para preencher):
                </p>
                <div className="flex flex-wrap gap-2">
                  {knownEquipmentsForCustomer.map((item) => (
                    <button
                      key={`${item.orderNumber}-${item.equipment.serialNumber}-${item.equipment.indoorModel}`}
                      type="button"
                      onClick={() => applyKnownEquipment(item.equipment)}
                      className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-left text-xs hover:bg-blue-50 cursor-pointer transition-colors"
                    >
                      <span className="font-semibold text-[#164E87]">
                        {item.equipment.brand} · {item.equipment.type}
                      </span>
                      <span className="block font-mono text-[11px] text-slate-500">
                        {[
                          item.equipment.outdoorModel || item.equipment.indoorModel,
                          item.equipment.serialNumber ? `S/N: ${item.equipment.serialNumber}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || item.orderNumber}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Marca *
                </label>
                <select
                  value={brand}
                  onChange={(e) => {
                    const next = e.target.value;
                    setBrand(next);
                    if (next !== 'Outra') {
                      setErrorMsg('');
                    }
                  }}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                >
                  {BRANDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                  <option value="Outra">Outra (especificar marca)</option>
                </select>
                {brand === 'Outra' && (
                  <input
                    type="text"
                    required
                    value={customBrand}
                    onChange={(e) => setCustomBrand(e.target.value)}
                    placeholder="Escreva o nome da marca..."
                    aria-label="Nome da outra marca"
                    className="mt-2 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tipo de Equipamento *
                </label>
                <select
                  value={equipmentType}
                  onChange={(e) => {
                    const next = e.target.value;
                    setEquipmentType(next);
                    if (next !== 'Outra') {
                      setErrorMsg('');
                    }
                  }}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                >
                  {EQUIPMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  <option value="Outra">Outra (especificar tipo)</option>
                </select>
                {equipmentType === 'Outra' && (
                  <input
                    type="text"
                    required
                    value={customEquipmentType}
                    onChange={(e) => setCustomEquipmentType(e.target.value)}
                    placeholder="Escreva o tipo de equipamento..."
                    aria-label="Nome do outro tipo de equipamento"
                    className="mt-2 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Data de Compra / Instalação
                </label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Modelo Unidade Interior / Principal
                </label>
                <input
                  type="text"
                  value={indoorModel}
                  onChange={(e) => setIndoorModel(e.target.value)}
                  placeholder="Ex: RCI-5.0FSR / Hydrobox"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Modelo Unidade Exterior
                </label>
                <input
                  type="text"
                  value={outdoorModel}
                  onChange={(e) => setOutdoorModel(e.target.value)}
                  placeholder="Ex: RAS-16FSXNPE"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nº de Série
                </label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="Número de série"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
                {serialLookupMatch && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!customerName.trim()) {
                        applyKnownCustomer(serialLookupMatch.customer);
                      }
                      applyKnownEquipment(serialLookupMatch.equipment);
                    }}
                    className="mt-1.5 w-full rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-left text-[11px] font-medium text-[#164E87] hover:bg-blue-100 cursor-pointer"
                  >
                    Nº série encontrado na {serialLookupMatch.orderNumber} ({serialLookupMatch.customer.name}) — clique para preencher ficha
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Secção 4: Avaria e Agendamento */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#164E87] border-b border-slate-200 pb-1.5">
              4. Avaria Reportada e Agendamento Técnico
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Descrição da Avaria Reportada *
                </label>
                <textarea
                  rows={3}
                  required
                  value={reportedFault}
                  onChange={(e) => setReportedFault(e.target.value)}
                  placeholder="Descreva os sintomas reportados pelo cliente ou instalador..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Código de Erro (se conhecido)
                </label>
                <input
                  type="text"
                  value={reportedErrorCode}
                  onChange={(e) => setReportedErrorCode(e.target.value)}
                  placeholder="Ex: E14, AL-09, 04"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900">Modo de Agendamento</p>
                  <p className="text-[11px] text-slate-500">
                    Guarde a OT em carteira para gerir por localidade ou atribua já dia e técnico.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-white p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleUnscheduled(true)}
                    className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      isUnscheduled
                        ? 'bg-[#164E87] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    Por Agendar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleUnscheduled(false)}
                    className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      !isUnscheduled
                        ? 'bg-[#164E87] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Agendar Já
                  </button>
                </div>
              </div>

              {isUnscheduled && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs text-sky-950 flex items-start gap-2">
                  <MapPin className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      OT registada sem data nem técnico (em carteira «Por Agendar»)
                    </p>
                    <p className="text-[11px] text-sky-900/90 mt-0.5">
                      Ficará agrupada pela localidade{' '}
                      <strong>
                        {city.trim() ||
                          (postalCode.trim() ? `CP ${postalCode.trim()}` : 'Sem Localidade Definida')}
                      </strong>{' '}
                      na <strong>Agenda Equipa</strong> e no filtro <strong>Por Agendar</strong> para
                      marcar o dia e o técnico mais tarde.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {!isUnscheduled && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Técnico Principal (Equipa Save21)
                    </label>
                    <select
                      value={technicianId}
                      onChange={(e) => handleTechnicianChange(e.target.value)}
                      className={`w-full min-h-[42px] rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 ${
                        scheduleConflictEntries.some(
                          (c) =>
                            technicians.find((t) => t.id === technicianId)?.name === c.techName
                        )
                          ? 'border-amber-400 bg-amber-50/40 text-amber-950 focus:border-amber-600 focus:ring-amber-500/20'
                          : 'border-slate-300 focus:border-[#164E87] focus:ring-[#164E87]/20'
                      }`}
                    >
                      <option value="">Por atribuir</option>
                      {technicians.map((tech) => {
                        const techConflicts = getTechnicianScheduleConflicts(
                          scheduleNotes,
                          tech.id,
                          scheduledDate,
                          scheduledPeriod
                        );
                        return (
                          <option key={tech.id} value={tech.id}>
                            {tech.name}
                            {techConflicts.length > 0
                              ? ` — [INDISPONÍVEL: ${techConflicts[0].type}]`
                              : ' — Técnico de AVAC'}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Data Agendada *
                    </label>
                    <input
                      type="date"
                      required={!isUnscheduled}
                      value={scheduledDate}
                      onChange={(e) => {
                        setScheduledDate(e.target.value);
                        setAllowConflictOverride(false);
                        setErrorMsg('');
                      }}
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Período
                    </label>
                    <select
                      value={scheduledPeriod}
                      onChange={(e) => {
                        setScheduledPeriod(e.target.value as SchedulePeriod);
                        setAllowConflictOverride(false);
                        setErrorMsg('');
                      }}
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                    >
                      <option value="Manhã">Manhã (08:30 – 12:30)</option>
                      <option value="Manhã/Tarde">Manhã/Tarde (Intermédio)</option>
                      <option value="Tarde">Tarde (14:00 – 18:00)</option>
                    </select>
                  </div>
                </div>

                <div className="rounded-xl border border-blue-200/80 bg-blue-50/60 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">
                        Confirmar agendamento ao cliente por email
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        {email.trim()
                          ? `Destinatário: ${email.trim()}`
                          : 'Sem email na ficha do cliente — pode preencher o destinatário ao abrir o Outlook.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleSendCustomerScheduleEmail}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#164E87] hover:bg-blue-50 cursor-pointer"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Enviar Email de Agendamento
                    </button>
                  </div>

                  {inlineCustomerEmailPayload && (
                    <div className="rounded-lg border border-blue-200 bg-white p-2.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#164E87]">
                          Email de agendamento preparado · texto copiado
                        </span>
                        <button
                          type="button"
                          onClick={() => setInlineCustomerEmailPayload(null)}
                          aria-label="Fechar atalhos de email ao cliente"
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={inlineCustomerEmailPayload.mailtoUrl}
                          target="_top"
                          rel="noopener noreferrer"
                          className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3 py-1 font-semibold text-white hover:bg-[#123F6D]"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Abrir Outlook (App)
                        </a>
                        <a
                          href={inlineCustomerEmailPayload.outlookUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1 font-semibold text-[#164E87] hover:bg-blue-50"
                        >
                          Abrir Outlook Web
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* 2º Técnico / Apoio em Obra */}
            {!isUnscheduled && technicians.length > 1 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      2º Técnico / Apoio em Obra (opcional)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Adicione um ou mais técnicos quando a assistência necessitar de equipa dupla.
                    </p>
                  </div>
                  <select
                    aria-label="Adicionar 2º técnico à ordem de trabalho"
                    value=""
                    onChange={(e) => handleAddAdditionalTechnician(e.target.value)}
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[#164E87] focus:outline-none"
                  >
                    <option value="">+ Adicionar 2º técnico...</option>
                    {technicians
                      .filter(
                        (tech) =>
                          tech.id !== technicianId && !additionalTechnicianIds.includes(tech.id)
                      )
                      .map((tech) => {
                        const techConflicts = getTechnicianScheduleConflicts(
                          scheduleNotes,
                          tech.id,
                          scheduledDate,
                          scheduledPeriod
                        );
                        return (
                          <option key={tech.id} value={tech.id}>
                            {tech.name}
                            {techConflicts.length > 0
                              ? ` — [INDISPONÍVEL: ${techConflicts[0].type}]`
                              : ''}
                          </option>
                        );
                      })}
                  </select>
                </div>

                {additionalTechnicianIds.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {additionalTechnicianIds.map((extraId) => {
                      const extraTech = technicians.find((t) => t.id === extraId);
                      if (!extraTech) return null;
                      const extraConflicts = getTechnicianScheduleConflicts(
                        scheduleNotes,
                        extraId,
                        scheduledDate,
                        scheduledPeriod
                      );
                      return (
                        <span
                          key={extraId}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            extraConflicts.length > 0
                              ? 'border-amber-300 bg-amber-50 text-amber-950'
                              : 'border-blue-200 bg-white text-slate-800'
                          }`}
                        >
                          <span>{extraTech.name}</span>
                          {extraConflicts.length > 0 && (
                            <span className="text-[10px] font-bold text-amber-800">
                              ({extraConflicts[0].type})
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveAdditionalTechnician(extraId)}
                            aria-label={`Remover ${extraTech.name}`}
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-red-700 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {scheduleConflictEntries.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-amber-950">
                      Aviso de Indisponibilidade na Equipa para {formatDatePt(scheduledDate)}
                    </p>
                    <ul className="space-y-0.5 text-amber-900">
                      {scheduleConflictEntries.map(({ techName, note }) => (
                        <li key={`${techName}-${note.id}`}>
                          • <span className="font-semibold">{techName}</span> —{' '}
                          <span className="font-semibold">{note.type}</span> ({note.period}):{' '}
                          <span className="font-medium">{note.title}</span>
                          {note.notes ? ` — ${note.notes}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <label className="flex items-center gap-2 rounded-lg border border-amber-200 bg-white/80 px-3 py-2 cursor-pointer font-semibold text-amber-950">
                  <input
                    type="checkbox"
                    checked={allowConflictOverride}
                    onChange={(e) => {
                      setAllowConflictOverride(e.target.checked);
                      if (e.target.checked) setErrorMsg('');
                    }}
                    className="h-4 w-4 rounded border-amber-400 text-amber-700 focus:ring-amber-600"
                  />
                  <span>
                    Confirmar agendamento mesmo sabendo da indisponibilidade assinalada
                  </span>
                </label>
              </div>
            )}
          </section>

          {/* Secção 5: Peças a Levar / Requisição ao Departamento de Peças */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#164E87] flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5" />
                5. Peças a Levar / Requisição ao Dept. Peças (Opcional)
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {requestedParts.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSendPartsEmailOnly}
                    className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#164E87] hover:bg-blue-100 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Enviar para Dept. Peças
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAddRequestedPart}
                  className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Peça a Requisitar
                </button>
              </div>
            </div>

            {requestedParts.length === 0 ? (
              <p className="text-xs text-slate-500">
                Sem peças pré-requisitadas. Utilize este bloco quando for necessário pedir peças ao
                Departamento de Peças para o técnico levar para a OT (ou gerir devoluções).
              </p>
            ) : (
              <div className="space-y-2.5">
                {partsError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                    {partsError}
                  </div>
                )}
                {inlineEmailPayload && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#164E87]">
                        Email preparado para o Departamento de Peças
                        {inlineEmailPayload.to ? ` (${inlineEmailPayload.to})` : ''} · texto
                        copiado
                      </span>
                      <button
                        type="button"
                        onClick={() => setInlineEmailPayload(null)}
                        className="text-slate-500 hover:text-slate-800 cursor-pointer"
                        aria-label="Fechar atalhos de email"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={inlineEmailPayload.mailtoUrl}
                        target="_top"
                        rel="noopener noreferrer"
                        className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3 py-1 font-semibold text-white hover:bg-[#123F6D]"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        Abrir Outlook (App)
                      </a>
                      <a
                        href={inlineEmailPayload.outlookUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1 font-semibold text-[#164E87] hover:bg-blue-50"
                      >
                        Abrir Outlook Web
                      </a>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Mail className="h-3.5 w-3.5 text-[#164E87] shrink-0" />
                    <span className="font-medium text-slate-600">Destinatários:</span>
                    {editingDeptEmail || !deptEmail.trim() ? (
                      <input
                        id="ot-dept-pecas-email"
                        type="text"
                        value={deptEmail}
                        onChange={(e) => setDeptEmail(e.target.value)}
                        onBlur={() => {
                          commitPartsDeptEmail();
                          if (deptEmail.trim()) setEditingDeptEmail(false);
                        }}
                        placeholder="nuno.santos@efcis.pt, nuno.baptista@efcis.pt"
                        className="w-full sm:w-80 min-h-[32px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-[#164E87] focus:outline-none"
                      />
                    ) : (
                      <span className="font-medium text-slate-800">{deptEmail}</span>
                    )}
                  </div>
                  {deptEmail.trim() && (
                    <button
                      type="button"
                      onClick={() => setEditingDeptEmail((prev) => !prev)}
                      className="text-[11px] font-semibold text-[#164E87] hover:underline cursor-pointer"
                    >
                      {editingDeptEmail ? 'Concluir' : 'Alterar'}
                    </button>
                  )}
                </div>
                {requestedParts.map((part) => (
                  <div
                    key={part.id}
                    className={`rounded-xl border p-3 space-y-2.5 ${
                      part.status === 'Para Devolver ao Dept. Peças'
                        ? 'border-amber-300 bg-amber-50/50'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Nº Requisição
                        </label>
                        <input
                          type="text"
                          value={part.requisitionNumber}
                          onChange={(e) =>
                            handleUpdateRequestedPart(part.id, {
                              requisitionNumber: e.target.value,
                            })
                          }
                          placeholder="REQ-2026-001"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Descrição da Peça *
                        </label>
                        <input
                          type="text"
                          value={part.description}
                          onChange={(e) =>
                            handleUpdateRequestedPart(part.id, { description: e.target.value })
                          }
                          placeholder="Ex: Placa Inverter / Sonda"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Ref. Fabricante
                        </label>
                        <input
                          type="text"
                          value={part.manufacturerRef}
                          onChange={(e) =>
                            handleUpdateRequestedPart(part.id, {
                              manufacturerRef: e.target.value,
                            })
                          }
                          placeholder="Referência"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Qtd.
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={part.quantity}
                          onChange={(e) =>
                            handleUpdateRequestedPart(part.id, {
                              quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveRequestedPart(part.id)}
                          aria-label="Remover peça requisitada"
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Estado no Dept. Peças / Obra
                        </label>
                        <select
                          value={part.status}
                          onChange={(e) =>
                            handleUpdateRequestedPart(part.id, {
                              status: e.target.value as RequestedPartStatus,
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                        >
                          {REQUESTED_PART_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Notas (opcional)
                        </label>
                        <input
                          type="text"
                          value={part.notes ?? ''}
                          onChange={(e) =>
                            handleUpdateRequestedPart(part.id, { notes: e.target.value })
                          }
                          placeholder="Observações sobre levantamento ou entrega"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Rodapé Fixo */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              {isEditing && initialOrder && onDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar OT
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#164E87] px-5 py-2 text-sm font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {isEditing ? 'Guardar Alterações' : 'Registar Ordem de Trabalho'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {confirmDelete && isEditing && initialOrder && onDelete && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-ot-title"
          aria-describedby="confirm-delete-ot-desc"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 id="confirm-delete-ot-title" className="text-base font-bold text-slate-900">
                  Eliminar Ordem de Trabalho?
                </h3>
                <p id="confirm-delete-ot-desc" className="text-sm text-slate-600 leading-relaxed">
                  Tem a certeza que pretende eliminar a OT{' '}
                  <strong className="font-mono text-slate-900">{initialOrder.orderNumber}</strong>
                  {initialOrder.customer.name ? ` (${initialOrder.customer.name})` : ''}? Esta ação
                  não pode ser anulada.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Não
              </button>
              <button
                type="button"
                onClick={() => onDelete(initialOrder.id)}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                Sim, eliminar OT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
