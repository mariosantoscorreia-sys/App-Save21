import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarOff,
  CalendarX2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit3,
  GripVertical,
  MapPin,
  Package,
  Phone,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  SCHEDULE_PERIODS,
  ScheduleBlockPeriod,
  SchedulePeriod,
  Technician,
  TechnicianScheduleBlockType,
  TechnicianScheduleNote,
  WorkOrder,
} from '../types';
import { cleanTelHref, formatDatePt } from '../utils/formatters';
import { getTechnicianScheduleConflicts, isUnavailabilityNote } from '../utils/scheduleConflicts';
import { groupOrdersByLocation, isOrderUnscheduled } from '../utils/scheduling';
import {
  getOrderTechnicians,
  isTechnicianAssignedToOrder,
} from '../utils/technicians';

interface TeamScheduleBoardProps {
  orders: WorkOrder[];
  technicians: Technician[];
  scheduleNotes?: TechnicianScheduleNote[];
  onSelectOrder: (order: WorkOrder) => void;
  onCreateForSlot: (technicianId: string, scheduledDate: string, scheduledPeriod: SchedulePeriod) => void;
  onScheduleOrder?: (order: WorkOrder) => void;
  onBatchScheduleOrders?: (orders: WorkOrder[], zoneLabel?: string) => void;
  onCreateUnscheduled?: () => void;
  onSaveScheduleNotes?: (notes: TechnicianScheduleNote[]) => void;
  onDeleteScheduleNote?: (noteId: string) => void;
}

interface AbsencePeriodEntry {
  id: string;
  startDate: string;
  endDate: string;
  period: ScheduleBlockPeriod;
}

const MANAGER_BLOCK_TYPES: Exclude<TechnicianScheduleBlockType, 'Nota Pessoal'>[] = [
  'Férias / Ausência',
  'Formação',
  'Oficina / Viatura',
  'Outra',
];

const BLOCK_PERIODS: ScheduleBlockPeriod[] = ['Dia Todo', ...SCHEDULE_PERIODS];

const QUICK_TITLES: Record<Exclude<TechnicianScheduleBlockType, 'Nota Pessoal'>, string[]> = {
  'Férias / Ausência': ['Férias', 'Pedido de Falta', 'Falta Justificada', 'Baixa Médica'],
  Formação: ['Formação Técnica', 'Certificação F-GAS'],
  'Oficina / Viatura': ['Oficina / Viatura', 'Inspeção Viatura'],
  Outra: [],
};

function getMondayOfWeek(referenceDate: Date): Date {
  const d = new Date(referenceDate);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDayHeader(d: Date): { weekday: string; dayMonth: string } {
  const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return {
    weekday: weekdays[d.getDay()],
    dayMonth: `${day}/${month}`,
  };
}

function getNoteCardTone(type: TechnicianScheduleBlockType): string {
  switch (type) {
    case 'Formação':
      return 'border-indigo-200 bg-indigo-50 text-indigo-950 hover:bg-indigo-100/80';
    case 'Oficina / Viatura':
      return 'border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200/70';
    case 'Outra':
      return 'border-purple-200 bg-purple-50 text-purple-950 hover:bg-purple-100/80';
    case 'Férias / Ausência':
    default:
      return 'border-amber-200 bg-amber-50 text-amber-950 hover:bg-amber-100/80';
  }
}

function buildDateRangeList(
  startIso: string,
  endIso: string,
  excludeWeekends: boolean
): string[] {
  if (!startIso) return [];
  const effectiveEnd = endIso && endIso >= startIso ? endIso : startIso;
  const startParts = startIso.split('-').map(Number);
  const endParts = effectiveEnd.split('-').map(Number);
  if (startParts.length !== 3 || endParts.length !== 3) return [];

  const cursor = new Date(startParts[0], startParts[1] - 1, startParts[2], 12, 0, 0);
  const endDate = new Date(endParts[0], endParts[1] - 1, endParts[2], 12, 0, 0);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(endDate.getTime())) return [];

  const dates: string[] = [];
  const isSingleDay = startIso === effectiveEnd;

  while (cursor <= endDate && dates.length < 90) {
    const dayOfWeek = cursor.getDay();
    if (!excludeWeekends || isSingleDay || (dayOfWeek !== 0 && dayOfWeek !== 6)) {
      dates.push(toIsoDate(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export const TeamScheduleBoard: React.FC<TeamScheduleBoardProps> = ({
  orders,
  technicians,
  scheduleNotes = [],
  onSelectOrder,
  onCreateForSlot,
  onScheduleOrder,
  onBatchScheduleOrders,
  onCreateUnscheduled,
  onSaveScheduleNotes,
  onDeleteScheduleNote,
}) => {
  const [weekOffset, setWeekOffset] = useState(0);
  const [pendingConflictSlot, setPendingConflictSlot] = useState<{
    tech: Technician;
    dateIso: string;
    period: SchedulePeriod;
    conflicts: TechnicianScheduleNote[];
  } | null>(null);
  const [pendingUnscheduledConflict, setPendingUnscheduledConflict] = useState<{
    orders: WorkOrder[];
    tech: Technician;
    dateIso: string;
    period: SchedulePeriod;
    conflicts: TechnicianScheduleNote[];
    zoneLabel?: string;
  } | null>(null);

  const todayIso = toIsoDate(new Date());

  // Carteira de OTs Por Agendar (agrupadas por localidade)
  const [isBacklogCollapsed, setIsBacklogCollapsed] = useState(false);
  const [selectedLocationKey, setSelectedLocationKey] = useState<string>('ALL');
  const [rowDrafts, setRowDrafts] = useState<
    Record<string, { technicianId: string; scheduledDate: string; scheduledPeriod: SchedulePeriod }>
  >({});
  const [zoneDrafts, setZoneDrafts] = useState<
    Record<string, { technicianId: string; scheduledDate: string; scheduledPeriod: SchedulePeriod }>
  >({});
  const [backlogError, setBacklogError] = useState<string>('');
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);
  const [dragOverSlotKey, setDragOverSlotKey] = useState<string | null>(null);

  // Modal de Gestão de Férias / Faltas / Ausências
  const [isAbsenceModalOpen, setIsAbsenceModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<TechnicianScheduleNote | undefined>(undefined);
  const [formTechId, setFormTechId] = useState<string>(technicians[0]?.id ?? '');
  const [formType, setFormType] = useState<Exclude<TechnicianScheduleBlockType, 'Nota Pessoal'>>(
    'Férias / Ausência'
  );
  const [formStartDate, setFormStartDate] = useState<string>(todayIso);
  const [formPeriod, setFormPeriod] = useState<ScheduleBlockPeriod>('Dia Todo');
  const [formRanges, setFormRanges] = useState<AbsencePeriodEntry[]>([
    { id: 'range-1', startDate: todayIso, endDate: todayIso, period: 'Dia Todo' },
  ]);
  const [formTitle, setFormTitle] = useState<string>('Férias');
  const [isCustomTitleMode, setIsCustomTitleMode] = useState<boolean>(false);
  const [formNotes, setFormNotes] = useState<string>('');
  const [excludeWeekends, setExcludeWeekends] = useState<boolean>(true);
  const [formError, setFormError] = useState<string>('');

  // Filtro da lista resumo de Férias / Ausências
  const [absenceFilterTechId, setAbsenceFilterTechId] = useState<string>('ALL');

  const unscheduledOrders = useMemo(
    () => orders.filter((o) => isOrderUnscheduled(o)),
    [orders]
  );

  const locationGroups = useMemo(
    () => groupOrdersByLocation(unscheduledOrders),
    [unscheduledOrders]
  );

  const visibleLocationGroups = useMemo(() => {
    if (selectedLocationKey === 'ALL') return locationGroups;
    const filtered = locationGroups.filter((g) => g.key === selectedLocationKey);
    return filtered.length > 0 ? filtered : locationGroups;
  }, [locationGroups, selectedLocationKey]);

  const handleDropOrderOnSlot = (
    targetTech: Technician,
    targetDateIso: string,
    targetPeriod: SchedulePeriod,
    orderId: string
  ) => {
    setDraggedOrderId(null);
    setDragOverSlotKey(null);
    if (!onScheduleOrder) return;
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.status === 'Concluído') return;
    if (
      order.technicianId === targetTech.id &&
      order.scheduledDate === targetDateIso &&
      order.scheduledPeriod === targetPeriod
    ) {
      return;
    }

    const updatedOrder: WorkOrder = {
      ...order,
      technicianId: targetTech.id,
      additionalTechnicianIds: (order.additionalTechnicianIds ?? []).filter(
        (id) => id !== targetTech.id
      ),
      scheduledDate: targetDateIso,
      scheduledPeriod: targetPeriod,
      status: order.status === 'Novo' ? 'Agendado' : order.status,
      updatedAt: new Date().toISOString(),
    };

    const conflicts = getTechnicianScheduleConflicts(
      scheduleNotes,
      targetTech.id,
      targetDateIso,
      targetPeriod
    );
    if (conflicts.length > 0) {
      setPendingUnscheduledConflict({
        orders: [updatedOrder],
        tech: targetTech,
        dateIso: targetDateIso,
        period: targetPeriod,
        conflicts,
      });
      return;
    }
    onScheduleOrder(updatedOrder);
  };

  const handleReturnOrderToUnscheduled = (order: WorkOrder) => {
    if (!onScheduleOrder || order.status === 'Concluído') return;
    onScheduleOrder({
      ...order,
      technicianId: '',
      additionalTechnicianIds: undefined,
      scheduledDate: '',
      status: order.status === 'Agendado' ? 'Novo' : order.status,
      updatedAt: new Date().toISOString(),
    });
  };

  const getRowDraft = (orderId: string) =>
    rowDrafts[orderId] ?? {
      technicianId: '',
      scheduledDate: todayIso,
      scheduledPeriod: 'Manhã' as SchedulePeriod,
    };

  const updateRowDraft = (
    orderId: string,
    patch: Partial<{ technicianId: string; scheduledDate: string; scheduledPeriod: SchedulePeriod }>
  ) => {
    setBacklogError('');
    setRowDrafts((prev) => ({
      ...prev,
      [orderId]: {
        ...(prev[orderId] ?? {
          technicianId: '',
          scheduledDate: todayIso,
          scheduledPeriod: 'Manhã' as SchedulePeriod,
        }),
        ...patch,
      },
    }));
  };

  const getZoneDraft = (zoneKey: string) =>
    zoneDrafts[zoneKey] ?? {
      technicianId: '',
      scheduledDate: todayIso,
      scheduledPeriod: 'Manhã' as SchedulePeriod,
    };

  const updateZoneDraft = (
    zoneKey: string,
    patch: Partial<{ technicianId: string; scheduledDate: string; scheduledPeriod: SchedulePeriod }>
  ) => {
    setBacklogError('');
    setZoneDrafts((prev) => ({
      ...prev,
      [zoneKey]: {
        ...(prev[zoneKey] ?? {
          technicianId: '',
          scheduledDate: todayIso,
          scheduledPeriod: 'Manhã' as SchedulePeriod,
        }),
        ...patch,
      },
    }));
  };

  const commitScheduledOrders = (ordersToCommit: WorkOrder[], zoneLabel?: string) => {
    if (ordersToCommit.length === 0) return;
    if (ordersToCommit.length > 1 && onBatchScheduleOrders) {
      onBatchScheduleOrders(ordersToCommit, zoneLabel);
      return;
    }
    if (onScheduleOrder) {
      for (const order of ordersToCommit) {
        onScheduleOrder(order);
      }
    }
  };

  const handleScheduleSingleUnscheduled = (order: WorkOrder) => {
    const draft = getRowDraft(order.id);
    if (!draft.technicianId || !draft.scheduledDate) {
      setBacklogError(
        `Selecione o técnico e a data para agendar a ${order.orderNumber} (${order.customer.name}).`
      );
      return;
    }
    const tech = technicians.find((t) => t.id === draft.technicianId);
    if (!tech) return;

    const updatedOrder: WorkOrder = {
      ...order,
      technicianId: draft.technicianId,
      additionalTechnicianIds: undefined,
      scheduledDate: draft.scheduledDate,
      scheduledPeriod: draft.scheduledPeriod,
      status: order.status === 'Novo' ? 'Agendado' : order.status,
    };

    const conflicts = getTechnicianScheduleConflicts(
      scheduleNotes,
      draft.technicianId,
      draft.scheduledDate,
      draft.scheduledPeriod
    );
    if (conflicts.length > 0) {
      setPendingUnscheduledConflict({
        orders: [updatedOrder],
        tech,
        dateIso: draft.scheduledDate,
        period: draft.scheduledPeriod,
        conflicts,
      });
      return;
    }
    commitScheduledOrders([updatedOrder]);
  };

  const handleScheduleZoneGroup = (zoneKey: string, zoneLabel: string, groupOrders: WorkOrder[]) => {
    const draft = getZoneDraft(zoneKey);
    if (!draft.technicianId || !draft.scheduledDate) {
      setBacklogError(
        `Selecione o técnico e a data no cabeçalho de «${zoneLabel}» para agendar a zona em bloco.`
      );
      return;
    }
    const tech = technicians.find((t) => t.id === draft.technicianId);
    if (!tech) return;

    const updatedOrders: WorkOrder[] = groupOrders.map((order) => ({
      ...order,
      technicianId: draft.technicianId,
      additionalTechnicianIds: undefined,
      scheduledDate: draft.scheduledDate,
      scheduledPeriod: draft.scheduledPeriod,
      status: order.status === 'Novo' ? 'Agendado' : order.status,
    }));

    const conflicts = getTechnicianScheduleConflicts(
      scheduleNotes,
      draft.technicianId,
      draft.scheduledDate,
      draft.scheduledPeriod
    );
    if (conflicts.length > 0) {
      setPendingUnscheduledConflict({
        orders: updatedOrders,
        tech,
        dateIso: draft.scheduledDate,
        period: draft.scheduledPeriod,
        conflicts,
        zoneLabel,
      });
      return;
    }
    commitScheduledOrders(updatedOrders, zoneLabel);
  };

  const weekDays = useMemo(() => {
    const baseMonday = getMondayOfWeek(new Date());
    baseMonday.setDate(baseMonday.getDate() + weekOffset * 7);
    return Array.from({ length: 6 }, (_, idx) => {
      const date = new Date(baseMonday);
      date.setDate(baseMonday.getDate() + idx);
      return {
        date,
        iso: toIsoDate(date),
        ...formatDayHeader(date),
      };
    });
  }, [weekOffset]);

  const hasMultiDayRange = useMemo(
    () => !editingNote && formRanges.some((r) => Boolean(r.startDate && r.endDate > r.startDate)),
    [editingNote, formRanges]
  );

  const plannedSlotsPreview = useMemo(() => {
    if (editingNote) {
      return formStartDate ? [{ date: formStartDate, period: formPeriod }] : [];
    }
    const seen = new Set<string>();
    const items: Array<{ date: string; period: ScheduleBlockPeriod }> = [];
    for (const range of formRanges) {
      if (!range.startDate) continue;
      const dates = buildDateRangeList(
        range.startDate,
        range.endDate || range.startDate,
        excludeWeekends
      );
      for (const dateIso of dates) {
        const key = `${dateIso}:${range.period}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ date: dateIso, period: range.period });
      }
    }
    return items;
  }, [editingNote, formStartDate, formPeriod, formRanges, excludeWeekends]);

  const managerAbsenceNotes = useMemo(() => {
    return scheduleNotes
      .filter((n) => isUnavailabilityNote(n))
      .filter((n) => absenceFilterTechId === 'ALL' || n.technicianId === absenceFilterTechId)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.technicianId.localeCompare(b.technicianId));
  }, [scheduleNotes, absenceFilterTechId]);

  const openCreateAbsenceModal = (presetTechId?: string, presetDate?: string) => {
    const defaultDate = presetDate || todayIso;
    setEditingNote(undefined);
    setFormTechId(presetTechId || technicians[0]?.id || '');
    setFormType('Férias / Ausência');
    setFormStartDate(defaultDate);
    setFormPeriod('Dia Todo');
    setFormRanges([
      {
        id: `range-${Date.now()}`,
        startDate: defaultDate,
        endDate: defaultDate,
        period: 'Dia Todo',
      },
    ]);
    setFormTitle('Férias');
    setIsCustomTitleMode(false);
    setFormNotes('');
    setExcludeWeekends(true);
    setFormError('');
    setIsAbsenceModalOpen(true);
  };

  const openEditAbsenceModal = (note: TechnicianScheduleNote) => {
    const normalizedType: Exclude<TechnicianScheduleBlockType, 'Nota Pessoal'> =
      note.type === 'Formação' || note.type === 'Oficina / Viatura' || note.type === 'Outra'
        ? note.type
        : 'Férias / Ausência';
    const isPreset = QUICK_TITLES[normalizedType].includes(note.title);
    setEditingNote(note);
    setFormTechId(note.technicianId);
    setFormType(normalizedType);
    setFormStartDate(note.date);
    setFormPeriod(note.period);
    setFormTitle(note.title);
    setIsCustomTitleMode(!isPreset);
    setFormNotes(note.notes || '');
    setExcludeWeekends(false);
    setFormError('');
    setIsAbsenceModalOpen(true);
  };

  const handleSelectBlockType = (nextType: Exclude<TechnicianScheduleBlockType, 'Nota Pessoal'>) => {
    const prevDefaults = Object.values(QUICK_TITLES).flat();
    setFormType(nextType);
    if (nextType === 'Outra') {
      setIsCustomTitleMode(true);
      if (prevDefaults.includes(formTitle.trim())) {
        setFormTitle('');
      }
      return;
    }
    if (!formTitle.trim() || prevDefaults.includes(formTitle.trim())) {
      setFormTitle(QUICK_TITLES[nextType][0] || '');
      setIsCustomTitleMode(false);
    }
  };

  const handleAddPeriodRow = () => {
    const last = formRanges[formRanges.length - 1];
    const baseDate = last?.endDate || last?.startDate || todayIso;
    setFormRanges((prev) => [
      ...prev,
      {
        id: `range-${Date.now()}-${prev.length + 1}`,
        startDate: baseDate,
        endDate: baseDate,
        period: 'Dia Todo',
      },
    ]);
  };

  const handleUpdatePeriodRow = (
    rowId: string,
    patch: Partial<Omit<AbsencePeriodEntry, 'id'>>
  ) => {
    setFormRanges((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const nextRow = { ...row, ...patch };
        if (patch.startDate && (!nextRow.endDate || nextRow.endDate < patch.startDate)) {
          nextRow.endDate = patch.startDate;
        }
        return nextRow;
      })
    );
  };

  const handleRemovePeriodRow = (rowId: string) => {
    setFormRanges((prev) => (prev.length > 1 ? prev.filter((row) => row.id !== rowId) : prev));
  };

  const handleSubmitAbsence = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveScheduleNotes) return;

    if (!formTechId) {
      setFormError('Selecione o técnico.');
      return;
    }
    if (!formTitle.trim()) {
      setFormError('Indique o motivo (ex: Férias, Pedido de Falta ou outra razão).');
      return;
    }

    const now = new Date().toISOString();

    if (editingNote) {
      if (!formStartDate) {
        setFormError('Indique a data.');
        return;
      }
      const updated: TechnicianScheduleNote = {
        ...editingNote,
        technicianId: formTechId,
        date: formStartDate,
        period: formPeriod,
        type: formType,
        title: formTitle.trim(),
        notes: formNotes.trim() || undefined,
        visibleToManager: true,
        updatedAt: now,
      };
      onSaveScheduleNotes([updated]);
      setIsAbsenceModalOpen(false);
      setEditingNote(undefined);
      return;
    }

    for (let i = 0; i < formRanges.length; i += 1) {
      const r = formRanges[i];
      if (!r.startDate) {
        setFormError(`Indique a data de início no período ${i + 1}.`);
        return;
      }
      if (r.endDate && r.endDate < r.startDate) {
        setFormError(`No período ${i + 1}, a data de fim não pode ser anterior ao início.`);
        return;
      }
    }

    if (plannedSlotsPreview.length === 0) {
      setFormError(
        'Os períodos selecionados apenas contêm fins de semana. Desmarque a exclusão de fins de semana para registar.'
      );
      return;
    }

    const batchId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const notesToSave: TechnicianScheduleNote[] = plannedSlotsPreview.map((slot, index) => ({
      id: `sch-${batchId}-${index}`,
      technicianId: formTechId,
      date: slot.date,
      period: slot.period,
      type: formType,
      title: formTitle.trim(),
      notes: formNotes.trim() || undefined,
      visibleToManager: true,
      createdAt: now,
      updatedAt: now,
    }));

    onSaveScheduleNotes(notesToSave);
    setIsAbsenceModalOpen(false);
  };

  const getSlotOrders = (techId: string, dateIso: string, period: SchedulePeriod) =>
    orders.filter(
      (o) =>
        isTechnicianAssignedToOrder(o, techId) &&
        o.scheduledDate === dateIso &&
        o.scheduledPeriod === period
    );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Agenda Semanal da Equipa Técnica
          </h2>
          <p className="text-xs text-slate-500">
            Consulte a ocupação, marque OTs nos espaços livres ou registe férias e faltas de cada técnico.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onSaveScheduleNotes && technicians.length > 0 && (
            <button
              type="button"
              onClick={() => openCreateAbsenceModal()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
            >
              <CalendarOff className="h-3.5 w-3.5 text-amber-700" />
              Registar Férias / Falta
            </button>
          )}
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w - 1)}
            className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Semana Anterior
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              weekOffset === 0
                ? 'border-[#164E87] bg-[#164E87] text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Esta Semana
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w + 1)}
            className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Próxima Semana
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Carteira de OTs Por Agendar (Agrupadas por Localidade) */}
      <section
        aria-label="OTs por agendar agrupadas por localidade"
        className="rounded-xl border border-sky-200 bg-white shadow-xs overflow-hidden"
      >
        <div className="bg-sky-50/80 border-b border-sky-200/80 px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <div className="rounded-lg bg-sky-100 p-1.5 text-[#164E87] shrink-0 mt-0.5">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900">
                  OTs Por Agendar por Zona / Distrito ({unscheduledOrders.length})
                </h3>
                {locationGroups.length > 0 && (
                  <span className="text-[11px] font-medium text-sky-900 bg-sky-100 px-2 py-0.5 rounded-md">
                    {locationGroups.length}{' '}
                    {locationGroups.length === 1 ? 'zona' : 'zonas'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                {unscheduledOrders.length === 0
                  ? 'Não existem ordens pendentes sem data — todas as OTs ativas já estão agendadas.'
                  : 'Agrupe deslocações por distrito (zona) e localidade e atribua técnico, dia e período numa só operação.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {locationGroups.length > 1 && !isBacklogCollapsed && (
              <select
                aria-label="Filtrar carteira por zona ou distrito"
                value={selectedLocationKey}
                onChange={(e) => setSelectedLocationKey(e.target.value)}
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#164E87] focus:outline-none"
              >
                <option value="ALL">Todas as zonas ({unscheduledOrders.length})</option>
                {locationGroups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label} ({g.orders.length})
                  </option>
                ))}
              </select>
            )}
            {onCreateUnscheduled && (
              <button
                type="button"
                onClick={onCreateUnscheduled}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#164E87] hover:bg-blue-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Nova OT Por Agendar
              </button>
            )}
            {unscheduledOrders.length > 0 && (
              <button
                type="button"
                onClick={() => setIsBacklogCollapsed((prev) => !prev)}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {isBacklogCollapsed ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    Mostrar ({unscheduledOrders.length})
                  </>
                ) : (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Recolher
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {unscheduledOrders.length > 0 && !isBacklogCollapsed && (
          <div className="p-4 space-y-4">
            {backlogError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 flex items-center justify-between gap-2"
              >
                <span>{backlogError}</span>
                <button
                  type="button"
                  onClick={() => setBacklogError('')}
                  aria-label="Fechar aviso"
                  className="text-red-700 hover:text-red-900 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {visibleLocationGroups.map((group) => {
              const zoneDraft = getZoneDraft(group.key);
              const zoneConflicts = zoneDraft.technicianId
                ? getTechnicianScheduleConflicts(
                    scheduleNotes,
                    zoneDraft.technicianId,
                    zoneDraft.scheduledDate,
                    zoneDraft.scheduledPeriod
                  )
                : [];
              return (
                <div
                  key={group.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden"
                >
                  {/* Cabeçalho da Zona / Distrito */}
                  <div className="bg-slate-100/80 border-b border-slate-200 px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <MapPin className="h-4 w-4 text-[#164E87] shrink-0" />
                      <span className="text-sm font-bold text-slate-900">{group.label}</span>
                      {group.localities.length > 0 && (
                        <span className="text-xs text-slate-600">
                          · {group.localities.join(', ')}
                        </span>
                      )}
                      <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                        {group.orders.length}{' '}
                        {group.orders.length === 1 ? 'OT por agendar' : 'OTs por agendar'}
                      </span>
                      {group.urgentCount > 0 && (
                        <span className="rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-bold text-red-800">
                          {group.urgentCount} urgente{group.urgentCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    {group.orders.length >= 2 && (onBatchScheduleOrders || onScheduleOrder) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label={`Técnico para agendar todas de ${group.label}`}
                          value={zoneDraft.technicianId}
                          onChange={(e) =>
                            updateZoneDraft(group.key, { technicianId: e.target.value })
                          }
                          className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium bg-white focus:border-[#164E87] focus:outline-none ${
                            zoneConflicts.length > 0
                              ? 'border-amber-400 bg-amber-50 text-amber-950'
                              : 'border-slate-300 text-slate-800'
                          }`}
                        >
                          <option value="">Técnico p/ toda a zona...</option>
                          {technicians.map((t) => {
                            const c = getTechnicianScheduleConflicts(
                              scheduleNotes,
                              t.id,
                              zoneDraft.scheduledDate,
                              zoneDraft.scheduledPeriod
                            );
                            return (
                              <option key={t.id} value={t.id}>
                                {t.name}
                                {c.length > 0 ? ` (Indisp.: ${c[0].type})` : ''}
                              </option>
                            );
                          })}
                        </select>
                        <input
                          type="date"
                          aria-label={`Data para todas de ${group.label}`}
                          value={zoneDraft.scheduledDate}
                          onChange={(e) =>
                            updateZoneDraft(group.key, { scheduledDate: e.target.value })
                          }
                          className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-800 focus:border-[#164E87] focus:outline-none"
                        />
                        <select
                          aria-label={`Período para todas de ${group.label}`}
                          value={zoneDraft.scheduledPeriod}
                          onChange={(e) =>
                            updateZoneDraft(group.key, {
                              scheduledPeriod: e.target.value as SchedulePeriod,
                            })
                          }
                          className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-[#164E87] focus:outline-none"
                        >
                          {SCHEDULE_PERIODS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            handleScheduleZoneGroup(group.key, group.label, group.orders)
                          }
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-[#164E87] px-3 py-1 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer whitespace-nowrap"
                        >
                          Agendar Zona ({group.orders.length})
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Linhas das OTs dessa Localidade */}
                  <div className="divide-y divide-slate-200 bg-white">
                    {group.orders.map((order) => {
                      const draft = getRowDraft(order.id);
                      const rowConflicts = draft.technicianId
                        ? getTechnicianScheduleConflicts(
                            scheduleNotes,
                            draft.technicianId,
                            draft.scheduledDate,
                            draft.scheduledPeriod
                          )
                        : [];
                      const model =
                        order.equipment.outdoorModel || order.equipment.indoorModel || '';
                      return (
                        <div
                          key={order.id}
                          className={`p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 ${
                            order.priority === 'Urgente' ? 'border-l-4 border-l-red-500' : ''
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                                {order.orderNumber}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {order.processRef}
                              </span>
                              {order.priority === 'Urgente' && (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-800">
                                  Urgente
                                </span>
                              )}
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                                {order.serviceType}
                              </span>
                              {order.customer.city.trim() && (
                                <span className="rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900">
                                  {order.customer.city.trim()}
                                </span>
                              )}
                              {order.requestedParts && order.requestedParts.length > 0 && (
                                <span className="inline-flex items-center gap-1 rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-900">
                                  <Package className="h-3 w-3" />
                                  Peças ({order.requestedParts.length})
                                </span>
                              )}
                            </div>

                            <p className="text-sm font-bold text-slate-900 truncate">
                              {order.customer.name}
                            </p>

                            <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span>
                                {order.customer.address}
                                {order.customer.postalCode ? `, ${order.customer.postalCode}` : ''}
                                {order.customer.city ? ` ${order.customer.city}` : ''}
                              </span>
                              {order.customer.phone && (
                                <>
                                  <span>·</span>
                                  <a
                                    href={cleanTelHref(order.customer.phone)}
                                    className="inline-flex items-center gap-1 font-mono text-[#164E87] hover:underline"
                                  >
                                    <Phone className="h-3 w-3" />
                                    {order.customer.phone}
                                  </a>
                                </>
                              )}
                            </p>

                            <p className="text-xs text-slate-500">
                              <strong className="text-slate-700">
                                {order.equipment.brand} · {order.equipment.type}
                              </strong>
                              {model ? ` (${model})` : ''} — {order.reportedFault}
                            </p>

                            {rowConflicts.length > 0 && (
                              <p className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                                Conflito na data escolhida: {rowConflicts[0].type} (
                                {rowConflicts[0].title})
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {onScheduleOrder && (
                              <>
                                <select
                                  aria-label={`Técnico para agendar ${order.orderNumber}`}
                                  value={draft.technicianId}
                                  onChange={(e) =>
                                    updateRowDraft(order.id, { technicianId: e.target.value })
                                  }
                                  className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-medium bg-white focus:border-[#164E87] focus:outline-none ${
                                    rowConflicts.length > 0
                                      ? 'border-amber-400 bg-amber-50 text-amber-950'
                                      : 'border-slate-300 text-slate-800'
                                  }`}
                                >
                                  <option value="">Selecionar técnico...</option>
                                  {technicians.map((t) => {
                                    const c = getTechnicianScheduleConflicts(
                                      scheduleNotes,
                                      t.id,
                                      draft.scheduledDate,
                                      draft.scheduledPeriod
                                    );
                                    return (
                                      <option key={t.id} value={t.id}>
                                        {t.name}
                                        {c.length > 0 ? ` (Indisp.: ${c[0].type})` : ''}
                                      </option>
                                    );
                                  })}
                                </select>
                                <input
                                  type="date"
                                  aria-label={`Data para agendar ${order.orderNumber}`}
                                  value={draft.scheduledDate}
                                  onChange={(e) =>
                                    updateRowDraft(order.id, { scheduledDate: e.target.value })
                                  }
                                  className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:border-[#164E87] focus:outline-none"
                                />
                                <select
                                  aria-label={`Período para agendar ${order.orderNumber}`}
                                  value={draft.scheduledPeriod}
                                  onChange={(e) =>
                                    updateRowDraft(order.id, {
                                      scheduledPeriod: e.target.value as SchedulePeriod,
                                    })
                                  }
                                  className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#164E87] focus:outline-none"
                                >
                                  {SCHEDULE_PERIODS.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleScheduleSingleUnscheduled(order)}
                                  className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-[#164E87] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer whitespace-nowrap"
                                >
                                  Agendar
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectOrder(order)}
                              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Editar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <th className="sticky left-0 z-10 bg-slate-50 border-r border-slate-200 px-3 py-2.5 text-left font-bold w-44">
                Técnico AVAC
              </th>
              {weekDays.map((day) => {
                const isToday = day.iso === todayIso;
                return (
                  <th
                    key={day.iso}
                    className={`border-r border-slate-200 last:border-r-0 px-2.5 py-2 text-center font-semibold ${
                      isToday ? 'bg-blue-50/70 text-[#164E87]' : ''
                    }`}
                  >
                    <span className="block text-[11px] uppercase tracking-wider">
                      {day.weekday}
                    </span>
                    <span className="font-mono text-xs tabular-nums">{day.dayMonth}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {technicians.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500">
                  Ainda não existem técnicos registados. Adicione técnicos no separador{' '}
                  <strong>Equipa Técnica</strong> para ver a agenda semanal.
                </td>
              </tr>
            ) : technicians.map((tech) => (
              <tr key={tech.id} className="hover:bg-slate-50/40">
                <td className="sticky left-0 z-10 bg-white border-r border-slate-200 px-3 py-2.5 align-top">
                  <p className="font-semibold text-slate-900 truncate">{tech.name}</p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">{tech.phone}</p>
                  {onSaveScheduleNotes && (
                    <button
                      type="button"
                      onClick={() => openCreateAbsenceModal(tech.id)}
                      className="mt-1.5 inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
                    >
                      <CalendarOff className="h-2.5 w-2.5" />
                      Férias / Falta
                    </button>
                  )}
                </td>
                {weekDays.map((day) => {
                  const isToday = day.iso === todayIso;
                  const visibleNotesForDay = scheduleNotes.filter(
                    (n) =>
                      n.visibleToManager &&
                      n.technicianId === tech.id &&
                      n.date === day.iso
                  );
                  const fullDayNotes = visibleNotesForDay.filter((n) => n.period === 'Dia Todo');

                  return (
                    <td
                      key={day.iso}
                      className={`border-r border-slate-200 last:border-r-0 p-1.5 align-top space-y-1.5 ${
                        isToday ? 'bg-blue-50/20' : ''
                      }`}
                    >
                      {fullDayNotes.map((note) => (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => onSaveScheduleNotes && openEditAbsenceModal(note)}
                          title={
                            onSaveScheduleNotes
                              ? `${note.notes || note.title} (clique para editar ou apagar)`
                              : note.notes || note.title
                          }
                          className={`w-full text-left rounded border px-1.5 py-1 text-[10px] transition-colors ${getNoteCardTone(
                            note.type
                          )} ${onSaveScheduleNotes ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          <p className="font-bold uppercase tracking-wider truncate">
                            {note.type} · Dia
                          </p>
                          <p className="font-medium truncate">{note.title}</p>
                        </button>
                      ))}

                      {SCHEDULE_PERIODS.map((period) => {
                        const slotOrders = getSlotOrders(tech.id, day.iso, period);
                        const periodNotes = visibleNotesForDay.filter((n) => n.period === period);
                        const slotConflicts = getTechnicianScheduleConflicts(
                          scheduleNotes,
                          tech.id,
                          day.iso,
                          period
                        );
                        const slotKey = `${tech.id}|${day.iso}|${period}`;
                        const isDragTarget = dragOverSlotKey === slotKey;
                        const shortBadge =
                          period === 'Manhã' ? 'M' : period === 'Manhã/Tarde' ? 'M/T' : 'T';
                        if (slotOrders.length === 0) {
                          return (
                            <div
                              key={period}
                              className={`space-y-1 rounded transition-colors ${
                                isDragTarget ? 'ring-2 ring-[#164E87] bg-blue-50/70' : ''
                              }`}
                              onDragOver={(e) => {
                                if (!draggedOrderId || !onScheduleOrder) return;
                                e.preventDefault();
                                if (dragOverSlotKey !== slotKey) setDragOverSlotKey(slotKey);
                              }}
                              onDragLeave={() => {
                                if (dragOverSlotKey === slotKey) setDragOverSlotKey(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                const droppedId =
                                  e.dataTransfer.getData('text/plain') || draggedOrderId;
                                if (droppedId) {
                                  handleDropOrderOnSlot(tech, day.iso, period, droppedId);
                                }
                              }}
                            >
                              {periodNotes.map((note) => (
                                <button
                                  key={note.id}
                                  type="button"
                                  onClick={() => onSaveScheduleNotes && openEditAbsenceModal(note)}
                                  title={
                                    onSaveScheduleNotes
                                      ? `${note.notes || note.title} (clique para editar ou apagar)`
                                      : note.notes || note.title
                                  }
                                  className={`w-full text-left rounded border px-1.5 py-1 text-[10px] transition-colors ${getNoteCardTone(
                                    note.type
                                  )} ${onSaveScheduleNotes ? 'cursor-pointer' : 'cursor-default'}`}
                                >
                                  <p className="font-bold truncate">
                                    {note.type} ({shortBadge})
                                  </p>
                                  <p className="truncate">{note.title}</p>
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => {
                                  if (slotConflicts.length > 0) {
                                    setPendingConflictSlot({
                                      tech,
                                      dateIso: day.iso,
                                      period,
                                      conflicts: slotConflicts,
                                    });
                                    return;
                                  }
                                  onCreateForSlot(tech.id, day.iso, period);
                                }}
                                title={
                                  slotConflicts.length > 0
                                    ? `${tech.name} tem ${slotConflicts[0].type} (${slotConflicts[0].title})`
                                    : `Agendar OT para ${tech.name} (${period})`
                                }
                                className={`w-full rounded border px-1.5 py-1 text-left text-[11px] flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                                  slotConflicts.length > 0
                                    ? 'border-amber-300 bg-amber-50/60 text-amber-800 hover:bg-amber-100/80'
                                    : 'border-dashed border-slate-200 text-slate-400 hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-800'
                                }`}
                              >
                                <span className="truncate">
                                  {slotConflicts.length > 0 ? `${period} · Indisponível` : period}
                                </span>
                                {slotConflicts.length > 0 ? (
                                  <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                                ) : (
                                  <Plus className="h-3 w-3 shrink-0" />
                                )}
                              </button>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={period}
                            className={`space-y-1 rounded transition-colors ${
                              isDragTarget ? 'ring-2 ring-[#164E87] bg-blue-50/70' : ''
                            }`}
                            onDragOver={(e) => {
                              if (!draggedOrderId || !onScheduleOrder) return;
                              e.preventDefault();
                              if (dragOverSlotKey !== slotKey) setDragOverSlotKey(slotKey);
                            }}
                            onDragLeave={() => {
                              if (dragOverSlotKey === slotKey) setDragOverSlotKey(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              const droppedId =
                                e.dataTransfer.getData('text/plain') || draggedOrderId;
                              if (droppedId) {
                                handleDropOrderOnSlot(tech, day.iso, period, droppedId);
                              }
                            }}
                          >
                            {periodNotes.map((note) => (
                              <button
                                key={note.id}
                                type="button"
                                onClick={() => onSaveScheduleNotes && openEditAbsenceModal(note)}
                                title={
                                  onSaveScheduleNotes
                                    ? `${note.notes || note.title} (clique para editar ou apagar)`
                                    : note.notes || note.title
                                }
                                className={`w-full text-left rounded border px-1.5 py-1 text-[10px] transition-colors ${getNoteCardTone(
                                  note.type
                                )} ${onSaveScheduleNotes ? 'cursor-pointer' : 'cursor-default'}`}
                              >
                                <p className="font-bold truncate">
                                  {note.type} ({shortBadge})
                                </p>
                                <p className="truncate">{note.title}</p>
                              </button>
                            ))}
                            {slotOrders.map((order) => {
                              const assignedTeam = getOrderTechnicians(order, technicians);
                              const companions = assignedTeam.filter((t) => t.id !== tech.id);
                              const canDrag = Boolean(
                                onScheduleOrder && order.status !== 'Concluído'
                              );
                              const hasConflict =
                                order.status !== 'Concluído' && slotConflicts.length > 0;
                              const statusTone = hasConflict
                                ? 'border-red-300 bg-red-50 text-red-950 ring-1 ring-red-300'
                                : order.status === 'Concluído'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                  : order.priority === 'Urgente'
                                    ? 'border-red-200 bg-red-50 text-red-900'
                                    : order.status === 'Aguarda Peça'
                                      ? 'border-orange-200 bg-orange-50 text-orange-900'
                                      : 'border-blue-200 bg-blue-50 text-blue-900';
                              return (
                                <div
                                  key={order.id}
                                  draggable={canDrag}
                                  onDragStart={(e) => {
                                    if (!canDrag) return;
                                    setDraggedOrderId(order.id);
                                    e.dataTransfer.setData('text/plain', order.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                  }}
                                  onDragEnd={() => {
                                    setDraggedOrderId(null);
                                    setDragOverSlotKey(null);
                                  }}
                                  className={`group rounded border px-1.5 py-1 text-left transition-opacity ${statusTone} ${
                                    draggedOrderId === order.id ? 'opacity-40' : 'hover:opacity-95'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <button
                                      type="button"
                                      onClick={() => onSelectOrder(order)}
                                      className="inline-flex items-center gap-0.5 font-mono font-bold text-[10px] cursor-pointer hover:underline min-w-0"
                                    >
                                      {canDrag && (
                                        <GripVertical className="h-2.5 w-2.5 opacity-40 shrink-0 cursor-grab" />
                                      )}
                                      <span className="truncate">{order.orderNumber}</span>
                                    </button>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <span className="text-[10px] font-medium opacity-80">
                                        {shortBadge}
                                      </span>
                                      {canDrag && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleReturnOrderToUnscheduled(order);
                                          }}
                                          title="Devolver OT a «Por Agendar»"
                                          aria-label={`Devolver ${order.orderNumber} a Por Agendar`}
                                          className="opacity-60 group-hover:opacity-100 rounded p-0.5 hover:bg-black/10 cursor-pointer"
                                        >
                                          <CalendarX2 className="h-2.5 w-2.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => onSelectOrder(order)}
                                    className="w-full text-left cursor-pointer"
                                  >
                                    <p className="text-[11px] font-medium truncate">
                                      {order.customer.name}
                                    </p>
                                    <p className="text-[10px] opacity-75 truncate">
                                      {order.equipment.brand} · {order.status}
                                    </p>
                                    {companions.length > 0 && (
                                      <p className="mt-0.5 text-[9px] font-semibold text-[#164E87] truncate">
                                        c/ {companions.map((c) => c.name).join(', ')}
                                      </p>
                                    )}
                                    {hasConflict && (
                                      <p className="mt-0.5 inline-flex items-center gap-1 rounded bg-red-100 px-1 py-0.5 text-[9px] font-bold text-red-800">
                                        <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                        Conflito: {slotConflicts[0].type}
                                      </p>
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mapa de Férias, Faltas e Ausências Registadas */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Mapa de Férias, Faltas e Ausências ({managerAbsenceNotes.length})
            </h3>
            <p className="text-xs text-slate-500">
              Registos partilhados entre a Gestão e os Técnicos. Qualquer conflito com OTs agendadas gera alerta automático.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Filtrar férias por técnico"
              value={absenceFilterTechId}
              onChange={(e) => setAbsenceFilterTechId(e.target.value)}
              className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="ALL">Todos os técnicos</option>
              {technicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            {onSaveScheduleNotes && technicians.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  openCreateAbsenceModal(
                    absenceFilterTechId !== 'ALL' ? absenceFilterTechId : undefined
                  )
                }
                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-[#164E87] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Marcar Férias / Falta
              </button>
            )}
          </div>
        </div>

        {managerAbsenceNotes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-500">
            Não existem férias, pedidos de falta ou ausências registadas
            {absenceFilterTechId !== 'ALL' ? ' para este técnico' : ''}.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {managerAbsenceNotes.map((note) => {
              const tech = technicians.find((t) => t.id === note.technicianId);
              return (
                <div
                  key={note.id}
                  className={`rounded-lg border px-3 py-2.5 flex items-start justify-between gap-2 ${getNoteCardTone(
                    note.type
                  )}`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[11px] font-bold tabular-nums">
                        {formatDatePt(note.date)}
                      </span>
                      <span className="text-[10px] font-semibold opacity-75">
                        · {note.period}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-bold truncate">
                      {tech?.name || 'Técnico'} — {note.title}
                    </p>
                    <p className="text-[11px] opacity-80 truncate">
                      {note.type}
                      {note.notes ? ` · ${note.notes}` : ''}
                    </p>
                  </div>
                  {(onSaveScheduleNotes || onDeleteScheduleNote) && (
                    <div className="flex items-center gap-1 shrink-0">
                      {onSaveScheduleNotes && (
                        <button
                          type="button"
                          onClick={() => openEditAbsenceModal(note)}
                          aria-label={`Editar ${note.title}`}
                          className="rounded p-1.5 hover:bg-black/5 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {onDeleteScheduleNote && (
                        <button
                          type="button"
                          onClick={() => onDeleteScheduleNote(note.id)}
                          aria-label={`Apagar ${note.title}`}
                          className="rounded p-1.5 text-red-700 hover:bg-red-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de Conflito ao Agendar OT */}
      {pendingConflictSlot && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-conflict-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="rounded-lg bg-amber-100 p-2 text-amber-800 shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="schedule-conflict-title" className="text-sm font-bold text-slate-900">
                    Técnico Indisponível na Agenda
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {pendingConflictSlot.tech.name} · {formatDatePt(pendingConflictSlot.dateIso)} (
                    {pendingConflictSlot.period})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingConflictSlot(null)}
                aria-label="Fechar aviso"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
              {pendingConflictSlot.conflicts.map((c) => (
                <p key={c.id}>
                  <span className="font-bold">{c.type}</span> ({c.period}):{' '}
                  <span className="font-medium">{c.title}</span>
                  {c.notes ? ` — ${c.notes}` : ''}
                </p>
              ))}
            </div>

            <p className="text-xs text-slate-600">
              Pretende mesmo abrir o agendamento de uma Ordem de Trabalho para este técnico nesta data?
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingConflictSlot(null)}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingConflictSlot;
                  setPendingConflictSlot(null);
                  onCreateForSlot(target.tech.id, target.dateIso, target.period);
                }}
                className="min-h-[38px] rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Agendar Mesmo Assim
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Conflito ao Agendar OTs da Carteira Por Agendar */}
      {pendingUnscheduledConflict && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unscheduled-conflict-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="rounded-lg bg-amber-100 p-2 text-amber-800 shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="unscheduled-conflict-title" className="text-sm font-bold text-slate-900">
                    Técnico Indisponível na Agenda
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {pendingUnscheduledConflict.tech.name} ·{' '}
                    {formatDatePt(pendingUnscheduledConflict.dateIso)} (
                    {pendingUnscheduledConflict.period})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingUnscheduledConflict(null)}
                aria-label="Fechar aviso"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
              {pendingUnscheduledConflict.conflicts.map((c) => (
                <p key={c.id}>
                  <span className="font-bold">{c.type}</span> ({c.period}):{' '}
                  <span className="font-medium">{c.title}</span>
                  {c.notes ? ` — ${c.notes}` : ''}
                </p>
              ))}
            </div>

            <p className="text-xs text-slate-600">
              Pretende mesmo agendar{' '}
              <strong>
                {pendingUnscheduledConflict.orders.length === 1
                  ? pendingUnscheduledConflict.orders[0].orderNumber
                  : `${pendingUnscheduledConflict.orders.length} OTs (${
                      pendingUnscheduledConflict.zoneLabel || 'zona'
                    })`}
              </strong>{' '}
              para este técnico nesta data?
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingUnscheduledConflict(null)}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const payload = pendingUnscheduledConflict;
                  setPendingUnscheduledConflict(null);
                  commitScheduledOrders(payload.orders, payload.zoneLabel);
                }}
                className="min-h-[38px] rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Agendar Mesmo Assim
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Registo / Edição de Férias / Faltas pelo Gestor */}
      {isAbsenceModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manager-absence-modal-title"
        >
          <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3
                  id="manager-absence-modal-title"
                  className="text-base font-bold text-slate-900"
                >
                  {editingNote
                    ? 'Editar Férias / Ausência'
                    : 'Registar Férias / Pedido de Falta'}
                </h3>
                <p className="text-xs text-slate-500">
                  Fica imediatamente visível na Agenda da Equipa e na agenda do técnico.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAbsenceModalOpen(false);
                  setEditingNote(undefined);
                }}
                aria-label="Fechar janela"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAbsence} className="overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="mgr-abs-tech"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Técnico *
                </label>
                <select
                  id="mgr-abs-tech"
                  value={formTechId}
                  onChange={(e) => setFormTechId(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                >
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tipo de Ausência / Bloqueio
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {MANAGER_BLOCK_TYPES.map((t) => {
                    const active = formType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => handleSelectBlockType(t)}
                        className={`min-h-[38px] rounded-lg border px-2 py-1.5 text-xs font-semibold text-center cursor-pointer transition-colors ${
                          active
                            ? 'border-[#164E87] bg-blue-50 text-[#164E87]'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              {editingNote ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="mgr-abs-start"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Data *
                    </label>
                    <input
                      id="mgr-abs-start"
                      type="date"
                      required
                      value={formStartDate}
                      onChange={(e) => setFormStartDate(e.target.value)}
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="mgr-abs-period"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Período *
                    </label>
                    <select
                      id="mgr-abs-period"
                      value={formPeriod}
                      onChange={(e) => setFormPeriod(e.target.value as ScheduleBlockPeriod)}
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                    >
                      {BLOCK_PERIODS.map((p) => (
                        <option key={p} value={p}>
                          {p === 'Manhã'
                            ? 'Manhã (08:30 – 12:30)'
                            : p === 'Tarde'
                              ? 'Tarde (14:00 – 18:00)'
                              : p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">
                      Datas / Períodos ({formRanges.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddPeriodRow}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#164E87]/30 bg-blue-50/70 px-2.5 py-1 text-[11px] font-semibold text-[#164E87] hover:bg-blue-100/70 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar outro período
                    </button>
                  </div>

                  <div className="space-y-2">
                    {formRanges.map((range, idx) => (
                      <div
                        key={range.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-2"
                      >
                        {formRanges.length > 1 && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-600">
                              Período {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemovePeriodRow(range.id)}
                              aria-label={`Remover período ${idx + 1}`}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remover
                            </button>
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label
                              htmlFor={`mgr-abs-start-${range.id}`}
                              className="block text-[11px] font-medium text-slate-600 mb-1"
                            >
                              Data Início *
                            </label>
                            <input
                              id={`mgr-abs-start-${range.id}`}
                              type="date"
                              required
                              value={range.startDate}
                              onChange={(e) =>
                                handleUpdatePeriodRow(range.id, { startDate: e.target.value })
                              }
                              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`mgr-abs-end-${range.id}`}
                              className="block text-[11px] font-medium text-slate-600 mb-1"
                            >
                              Data Fim
                            </label>
                            <input
                              id={`mgr-abs-end-${range.id}`}
                              type="date"
                              min={range.startDate}
                              value={range.endDate}
                              onChange={(e) =>
                                handleUpdatePeriodRow(range.id, { endDate: e.target.value })
                              }
                              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`mgr-abs-period-${range.id}`}
                              className="block text-[11px] font-medium text-slate-600 mb-1"
                            >
                              Turno *
                            </label>
                            <select
                              id={`mgr-abs-period-${range.id}`}
                              value={range.period}
                              onChange={(e) =>
                                handleUpdatePeriodRow(range.id, {
                                  period: e.target.value as ScheduleBlockPeriod,
                                })
                              }
                              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                            >
                              {BLOCK_PERIODS.map((p) => (
                                <option key={p} value={p}>
                                  {p === 'Manhã'
                                    ? 'Manhã (08:30 – 12:30)'
                                    : p === 'Tarde'
                                      ? 'Tarde (14:00 – 18:00)'
                                      : p}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {(hasMultiDayRange || formRanges.length > 1) && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 space-y-1.5">
                      {hasMultiDayRange && (
                        <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={excludeWeekends}
                            onChange={(e) => setExcludeWeekends(e.target.checked)}
                            className="h-4 w-4 accent-[#164E87] rounded"
                          />
                          <span className="font-medium">
                            Excluir fins de semana (Sábados e Domingos)
                          </span>
                        </label>
                      )}
                      <p className="text-[11px] text-slate-500">
                        Serão registados <strong>{plannedSlotsPreview.length}</strong>{' '}
                        {plannedSlotsPreview.length === 1 ? 'dia' : 'dias'}
                        {formRanges.length > 1 ? ` em ${formRanges.length} períodos` : ''} na agenda
                        do técnico.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="mgr-abs-title"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Motivo / Descrição *
                </label>
                <div className="flex items-center gap-1.5 flex-wrap mb-2">
                  {QUICK_TITLES[formType].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setFormTitle(preset);
                        setIsCustomTitleMode(false);
                      }}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                        !isCustomTitleMode && formTitle === preset
                          ? 'border-[#164E87] bg-blue-50 text-[#164E87]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomTitleMode(true);
                      if (QUICK_TITLES[formType].includes(formTitle.trim())) {
                        setFormTitle('');
                      }
                    }}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                      isCustomTitleMode ||
                      (formTitle.trim() !== '' && !QUICK_TITLES[formType].includes(formTitle.trim()))
                        ? 'border-[#164E87] bg-blue-50 text-[#164E87]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Outra
                  </button>
                </div>
                <input
                  id="mgr-abs-title"
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => {
                    setFormTitle(e.target.value);
                    setIsCustomTitleMode(!QUICK_TITLES[formType].includes(e.target.value.trim()));
                  }}
                  placeholder={
                    isCustomTitleMode || formType === 'Outra'
                      ? 'Especifique o motivo da ausência...'
                      : 'Ex: Férias anuais / Pedido de falta / Consulta'
                  }
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="mgr-abs-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Observações (opcional)
                </label>
                <textarea
                  id="mgr-abs-notes"
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ex: Aprovado pela direção / Compensação de horas..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                {editingNote && onDeleteScheduleNote ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteScheduleNote(editingNote.id);
                      setIsAbsenceModalOpen(false);
                      setEditingNote(undefined);
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Apagar
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAbsenceModalOpen(false);
                      setEditingNote(undefined);
                    }}
                    className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {editingNote ? 'Guardar Alterações' : 'Registar na Agenda'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
