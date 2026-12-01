import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  MapPin,
  Phone,
  Play,
  Save,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  SCHEDULE_PERIODS,
  ScheduleBlockPeriod,
  Technician,
  TechnicianScheduleBlockType,
  TechnicianScheduleNote,
  WorkOrder,
} from '../types';
import { buildGoogleMapsUrl, cleanTelHref } from '../utils/formatters';
import { getOrderTechnicians, isTechnicianAssignedToOrder } from '../utils/technicians';
import { PriorityLabel, StatusLabel } from './StatusBadge';

interface TechnicianPersonalScheduleProps {
  technicianId: string;
  technicianName: string;
  technicians?: Technician[];
  orders: WorkOrder[];
  scheduleNotes: TechnicianScheduleNote[];
  onStartIntervention: (order: WorkOrder) => void;
  onOpenReport: (order: WorkOrder) => void;
  onViewPdf: (order: WorkOrder) => void;
  onSaveScheduleNote: (note: TechnicianScheduleNote) => void;
  onDeleteScheduleNote: (noteId: string) => void;
}

const BLOCK_TYPES: TechnicianScheduleBlockType[] = [
  'Nota Pessoal',
  'Férias / Ausência',
  'Formação',
  'Oficina / Viatura',
  'Outra',
];

const BLOCK_PERIODS: ScheduleBlockPeriod[] = ['Dia Todo', ...SCHEDULE_PERIODS];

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

function formatDayInfo(d: Date): { weekdayLong: string; weekdayShort: string; dayMonth: string } {
  const weekdaysLong = [
    'Domingo',
    'Segunda-feira',
    'Terça-feira',
    'Quarta-feira',
    'Quinta-feira',
    'Sexta-feira',
    'Sábado',
  ];
  const weekdaysShort = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return {
    weekdayLong: weekdaysLong[d.getDay()],
    weekdayShort: weekdaysShort[d.getDay()],
    dayMonth: `${day}/${month}`,
  };
}

function getOrderAccent(order: WorkOrder): string {
  if (order.priority === 'Urgente' && order.status !== 'Concluído') {
    return 'border-l-4 border-l-red-500';
  }
  switch (order.status) {
    case 'Concluído':
      return 'border-l-4 border-l-emerald-500';
    case 'Aguarda Peça':
      return 'border-l-4 border-l-orange-500';
    case 'Em Diagnóstico':
      return 'border-l-4 border-l-[#164E87]';
    case 'Agendado':
      return 'border-l-4 border-l-indigo-500';
    default:
      return 'border-l-4 border-l-sky-500';
  }
}

function getNoteTone(type: TechnicianScheduleBlockType): string {
  switch (type) {
    case 'Férias / Ausência':
      return 'border-amber-200 bg-amber-50/90 text-amber-950';
    case 'Formação':
      return 'border-indigo-200 bg-indigo-50/80 text-indigo-950';
    case 'Oficina / Viatura':
      return 'border-slate-300 bg-slate-100 text-slate-900';
    case 'Outra':
      return 'border-purple-200 bg-purple-50/80 text-purple-950';
    case 'Nota Pessoal':
    default:
      return 'border-sky-200 bg-sky-50/80 text-sky-950';
  }
}

export const TechnicianPersonalSchedule: React.FC<TechnicianPersonalScheduleProps> = ({
  technicianId,
  technicianName,
  technicians = [],
  orders,
  scheduleNotes,
  onStartIntervention,
  onOpenReport,
  onViewPdf,
  onSaveScheduleNote,
  onDeleteScheduleNote,
}) => {
  const [weekOffset, setWeekOffset] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<TechnicianScheduleNote | undefined>(undefined);

  // Estado do formulário de Nota / Ausência
  const todayIso = toIsoDate(new Date());
  const [formDate, setFormDate] = useState(todayIso);
  const [formPeriod, setFormPeriod] = useState<ScheduleBlockPeriod>('Dia Todo');
  const [formType, setFormType] = useState<TechnicianScheduleBlockType>('Nota Pessoal');
  const [formTitle, setFormTitle] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formVisibleToManager, setFormVisibleToManager] = useState(false);
  const [formError, setFormError] = useState('');

  const myOrders = useMemo(
    () => orders.filter((o) => isTechnicianAssignedToOrder(o, technicianId)),
    [orders, technicianId]
  );

  const myNotes = useMemo(
    () => scheduleNotes.filter((n) => n.technicianId === technicianId),
    [scheduleNotes, technicianId]
  );

  const weekDays = useMemo(() => {
    const baseMonday = getMondayOfWeek(new Date());
    baseMonday.setDate(baseMonday.getDate() + weekOffset * 7);
    const days = Array.from({ length: 7 }, (_, idx) => {
      const date = new Date(baseMonday);
      date.setDate(baseMonday.getDate() + idx);
      return {
        date,
        iso: toIsoDate(date),
        ...formatDayInfo(date),
      };
    });
    // Mostrar domingo apenas se existir alguma OT ou nota nesse domingo
    const sunday = days[6];
    const hasSundayItems =
      myOrders.some((o) => o.scheduledDate === sunday.iso) ||
      myNotes.some((n) => n.date === sunday.iso);
    return hasSundayItems ? days : days.slice(0, 6);
  }, [weekOffset, myOrders, myNotes]);

  const weekOrderStats = useMemo(() => {
    const weekIsoSet = new Set(weekDays.map((d) => d.iso));
    const weekOrders = myOrders.filter((o) => weekIsoSet.has(o.scheduledDate));
    const pending = weekOrders.filter((o) => o.status !== 'Concluído').length;
    const urgent = weekOrders.filter(
      (o) => o.priority === 'Urgente' && o.status !== 'Concluído'
    ).length;
    const weekNotesCount = myNotes.filter((n) => weekIsoSet.has(n.date)).length;
    return {
      total: weekOrders.length,
      pending,
      urgent,
      notes: weekNotesCount,
    };
  }, [weekDays, myOrders, myNotes]);

  const openCreateModal = (presetDate?: string) => {
    setEditingNote(undefined);
    setFormDate(presetDate || todayIso);
    setFormPeriod('Dia Todo');
    setFormType('Nota Pessoal');
    setFormTitle('');
    setFormNotes('');
    setFormVisibleToManager(false);
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (note: TechnicianScheduleNote) => {
    setEditingNote(note);
    setFormDate(note.date);
    setFormPeriod(note.period);
    setFormType(note.type);
    setFormTitle(note.title);
    setFormNotes(note.notes || '');
    setFormVisibleToManager(note.visibleToManager);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleTypeChange = (nextType: TechnicianScheduleBlockType) => {
    setFormType(nextType);
    if (!editingNote) {
      setFormVisibleToManager(nextType !== 'Nota Pessoal');
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const trimmedTitle = formTitle.trim();
    if (!trimmedTitle) {
      setFormError('Indique um título ou resumo para o registo.');
      return;
    }
    const now = new Date().toISOString();
    onSaveScheduleNote({
      id: editingNote?.id ?? `sch-${Date.now()}`,
      technicianId,
      date: formDate,
      period: formPeriod,
      type: formType,
      title: trimmedTitle,
      notes: formNotes.trim(),
      visibleToManager: formVisibleToManager,
      createdAt: editingNote?.createdAt ?? now,
      updatedAt: now,
    });
    setIsModalOpen(false);
    setEditingNote(undefined);
  };

  const rangeLabel =
    weekDays.length > 0
      ? `${weekDays[0].dayMonth} — ${weekDays[weekDays.length - 1].dayMonth}`
      : '';

  return (
    <div className="space-y-4">
      {/* Cabeçalho e Navegação Semanal */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900">
                Minha Agenda Semanal
              </h2>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-mono font-semibold text-slate-700 tabular-nums">
                {rangeLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Planeamento de {technicianName} por dia e período, com lembretes e registo de ausências.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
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
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Seguinte
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              + Nota / Ausência
            </button>
          </div>
        </div>

        {/* Resumo rápido da semana */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums">
          <span>
            OTs na semana: <strong className="text-slate-900">{weekOrderStats.total}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Por concluir: <strong className="text-[#164E87]">{weekOrderStats.pending}</strong>
          </span>
          {weekOrderStats.urgent > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-red-700 font-semibold">
                Urgentes: {weekOrderStats.urgent}
              </span>
            </>
          )}
          {weekOrderStats.notes > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Notas / Ausências: <strong className="text-slate-900">{weekOrderStats.notes}</strong>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Grelha Semanal Responsiva (Dia a dia) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {weekDays.map((day) => {
          const isToday = day.iso === todayIso;
          const dayOrders = myOrders.filter((o) => o.scheduledDate === day.iso);
          const dayNotes = myNotes.filter((n) => n.date === day.iso);
          const fullDayNotes = dayNotes.filter((n) => n.period === 'Dia Todo');
          const hasAnyItem = dayOrders.length > 0 || dayNotes.length > 0;

          return (
            <section
              key={day.iso}
              className={`rounded-2xl border bg-white shadow-xs flex flex-col overflow-hidden ${
                isToday ? 'border-[#164E87] ring-1 ring-[#164E87]/20' : 'border-slate-200'
              }`}
            >
              {/* Cabeçalho do Dia */}
              <div
                className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                  isToday ? 'bg-blue-50/70 border-blue-200' : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`text-sm font-bold truncate ${
                      isToday ? 'text-[#164E87]' : 'text-slate-900'
                    }`}
                  >
                    {day.weekdayLong}
                  </span>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {day.dayMonth}
                  </span>
                  {isToday && (
                    <span className="rounded bg-[#164E87] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                      Hoje
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {dayOrders.length > 0 && (
                    <span className="rounded-md bg-white border border-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                      {dayOrders.length} OT{dayOrders.length > 1 ? 's' : ''}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => openCreateModal(day.iso)}
                    title={`Adicionar nota ou ausência em ${day.dayMonth}`}
                    className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-[#164E87] hover:text-[#164E87] cursor-pointer"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Conteúdo do Dia */}
              <div className="p-3.5 space-y-3 flex-1">
                {/* Notas/Bloqueios de Dia Todo */}
                {fullDayNotes.map((note) => (
                  <div
                    key={note.id}
                    className={`rounded-xl border p-2.5 text-xs space-y-1 ${getNoteTone(note.type)}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold uppercase tracking-wider text-[10px]">
                            {note.type} · Dia Todo
                          </span>
                          <span
                            title={
                              note.visibleToManager
                                ? 'Visível na agenda da gestão'
                                : 'Apenas visível na sua agenda'
                            }
                            className="inline-flex items-center gap-0.5 text-[10px] opacity-75"
                          >
                            {note.visibleToManager ? (
                              <>
                                <Eye className="h-3 w-3" /> Gestão
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3 w-3" /> Privada
                              </>
                            )}
                          </span>
                        </div>
                        <p className="font-semibold mt-0.5">{note.title}</p>
                        {note.notes && <p className="text-[11px] opacity-85 mt-0.5">{note.notes}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditModal(note)}
                        aria-label="Editar registo"
                        className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded border border-current/20 bg-white/60 hover:bg-white cursor-pointer shrink-0"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}

                {!hasAnyItem ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-6 px-3 text-center">
                    <p className="text-xs text-slate-400">Sem serviços agendados neste dia.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {SCHEDULE_PERIODS.map((period) => {
                      const periodOrders = dayOrders.filter((o) => o.scheduledPeriod === period);
                      const periodNotes = dayNotes.filter((n) => n.period === period);
                      if (periodOrders.length === 0 && periodNotes.length === 0) {
                        return null;
                      }

                      return (
                        <div key={period} className="space-y-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#164E87]" />
                            {period}
                          </p>

                          {periodNotes.map((note) => (
                            <div
                              key={note.id}
                              className={`rounded-xl border p-2.5 text-xs ${getNoteTone(note.type)}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold uppercase tracking-wider text-[10px]">
                                      {note.type}
                                    </span>
                                    <span className="inline-flex items-center gap-0.5 text-[10px] opacity-75">
                                      {note.visibleToManager ? (
                                        <>
                                          <Eye className="h-3 w-3" /> Gestão
                                        </>
                                      ) : (
                                        <>
                                          <EyeOff className="h-3 w-3" /> Privada
                                        </>
                                      )}
                                    </span>
                                  </div>
                                  <p className="font-semibold mt-0.5">{note.title}</p>
                                  {note.notes && (
                                    <p className="text-[11px] opacity-85 mt-0.5">{note.notes}</p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(note)}
                                  aria-label="Editar registo"
                                  className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded border border-current/20 bg-white/60 hover:bg-white cursor-pointer shrink-0"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}

                          {periodOrders.map((order) => {
                            const isStarted =
                              order.status === 'Em Diagnóstico' ||
                              order.status === 'Aguarda Peça' ||
                              order.status === 'Concluído';

                            return (
                              <div
                                key={order.id}
                                className={`rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2 ${getOrderAccent(order)}`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                                      {order.orderNumber}
                                    </p>
                                    <p className="text-xs font-bold text-slate-900 truncate">
                                      {order.customer.name}
                                    </p>
                                  </div>
                                  <PriorityLabel priority={order.priority} />
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <StatusLabel status={order.status} />
                                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                                    <Wrench className="h-3 w-3 text-[#164E87]" />
                                    {order.equipment.brand} · {order.equipment.type}
                                  </span>
                                </div>

                                <p className="text-[11px] text-slate-600 flex items-center gap-1 truncate">
                                  <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                                  <span className="truncate">
                                    {order.customer.city} — {order.customer.address}
                                  </span>
                                </p>
                                {(() => {
                                  const companions = getOrderTechnicians(order, technicians).filter(
                                    (t) => t.id !== technicianId
                                  );
                                  if (companions.length === 0) return null;
                                  return (
                                    <p className="text-[11px] text-[#164E87] font-medium flex items-center gap-1 truncate">
                                      <Users className="h-3 w-3 shrink-0" />
                                      <span className="truncate">
                                        c/ {companions.map((c) => c.name).join(', ')}
                                      </span>
                                    </p>
                                  );
                                })()}

                                <div className="pt-1.5 border-t border-slate-200/80 flex items-center gap-1.5 flex-wrap">
                                  <a
                                    href={cleanTelHref(order.customer.phone)}
                                    className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Phone className="h-3 w-3 text-[#164E87]" />
                                    Ligar
                                  </a>
                                  <a
                                    href={buildGoogleMapsUrl(order.customer)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <MapPin className="h-3 w-3 text-[#164E87]" />
                                    Mapa
                                  </a>
                                  {order.status === 'Concluído' ? (
                                    <button
                                      type="button"
                                      onClick={() => onViewPdf(order)}
                                      className="ml-auto min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                                    >
                                      <FileText className="h-3 w-3" />
                                      Folha A4
                                    </button>
                                  ) : !isStarted ? (
                                    <button
                                      type="button"
                                      onClick={() => onStartIntervention(order)}
                                      className="ml-auto min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-[#164E87] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                                    >
                                      <Play className="h-3 w-3" />
                                      Iniciar
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => onOpenReport(order)}
                                      className="ml-auto min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-[#164E87] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                                    >
                                      <ClipboardList className="h-3 w-3" />
                                      Abrir Folha
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Modal de Registo / Edição de Nota ou Ausência Pessoal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-note-modal-title"
        >
          <div className="w-full sm:max-w-md max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 id="schedule-note-modal-title" className="text-base font-bold text-slate-900">
                  {editingNote ? 'Editar Registo de Agenda' : 'Nova Nota / Ausência'}
                </h3>
                <p className="text-xs text-slate-500">Agenda pessoal de {technicianName}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fechar janela"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sch-date" className="block text-xs font-medium text-slate-700 mb-1">
                    Data *
                  </label>
                  <input
                    id="sch-date"
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                  />
                </div>
                <div>
                  <label htmlFor="sch-period" className="block text-xs font-medium text-slate-700 mb-1">
                    Período *
                  </label>
                  <select
                    id="sch-period"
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

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Tipo de Registo</span>
                <div className="grid grid-cols-2 gap-2">
                  {BLOCK_TYPES.map((t) => {
                    const active = formType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => handleTypeChange(t)}
                        className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-left cursor-pointer transition-colors ${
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

              <div>
                <label htmlFor="sch-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Descrição / Título *
                </label>
                <input
                  id="sch-title"
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ex: Revisão da carrinha / Levar R32 / Férias"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <div>
                <label htmlFor="sch-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Observações (opcional)
                </label>
                <textarea
                  id="sch-notes"
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Detalhes adicionais ou material necessário..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formVisibleToManager}
                  onChange={(e) => setFormVisibleToManager(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#164E87] rounded"
                />
                <span>
                  <strong className="text-slate-900">Mostrar na agenda da Gestão</strong>
                  <span className="block text-[11px] text-slate-500 mt-0.5">
                    Útil para férias, formação ou oficina da viatura, evitando marcações no mesmo horário.
                  </span>
                </span>
              </label>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                {editingNote ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteScheduleNote(editingNote.id);
                      setIsModalOpen(false);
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
                    onClick={() => setIsModalOpen(false)}
                    className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Guardar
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
