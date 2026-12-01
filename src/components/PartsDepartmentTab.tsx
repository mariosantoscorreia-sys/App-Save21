import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  Mail,
  Package,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import {
  REQUESTED_PART_STATUSES,
  RequestedPartStatus,
  Technician,
  WorkOrder,
  WorkOrderRequestedPart,
} from '../types';
import {
  PartsDeptExportEntry,
  PartsEmailPayload,
  buildPartsDepartmentEmailData,
  buildPartsDepartmentRequestText,
  buildPartsDepartmentReturnText,
  triggerMailto,
} from '../utils/exports';
import { formatDatePt } from '../utils/formatters';
import { formatOrderTechniciansLabel } from '../utils/technicians';

interface PartsDepartmentTabProps {
  orders: WorkOrder[];
  technicians: Technician[];
  partsDepartmentEmail?: string;
  onSavePartsDepartmentEmail?: (email: string) => void;
  onPartsEmailReady?: (payload: PartsEmailPayload) => void;
  onUpdateOrder: (order: WorkOrder) => void;
  onEditOrder: (order: WorkOrder) => void;
  onNotifyToast?: (message: string) => void;
}

type PartsFilterGroup =
  | 'Todos'
  | 'PendentesPedido'
  | 'EmTransito'
  | 'ParaDevolver'
  | 'Fechados'
  | RequestedPartStatus;

function getNextRequisitionSuggestion(orders: WorkOrder[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  for (const order of orders) {
    for (const part of order.requestedParts ?? []) {
      const match = part.requisitionNumber.match(/(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
      }
    }
  }
  return `REQ-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

export function getRequestedPartStatusStyle(status: RequestedPartStatus): string {
  switch (status) {
    case 'Pedida ao Dept. Peças':
      return 'bg-sky-50 text-sky-900 border-sky-200';
    case 'Pronta para Levantamento':
      return 'bg-indigo-50 text-indigo-900 border-indigo-200';
    case 'Entregue ao Técnico':
      return 'bg-blue-50 text-[#164E87] border-blue-200';
    case 'Aplicada na OT':
      return 'bg-emerald-50 text-emerald-900 border-emerald-200';
    case 'Para Devolver ao Dept. Peças':
      return 'bg-amber-50 text-amber-950 border-amber-300 font-semibold';
    case 'Devolvida ao Dept. Peças':
      return 'bg-purple-50 text-purple-900 border-purple-200';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-300';
  }
}

export const PartsDepartmentTab: React.FC<PartsDepartmentTabProps> = ({
  orders,
  technicians,
  partsDepartmentEmail = '',
  onSavePartsDepartmentEmail,
  onPartsEmailReady,
  onUpdateOrder,
  onEditOrder,
  onNotifyToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGroup, setFilterGroup] = useState<PartsFilterGroup>('Todos');
  const [showAddForm, setShowAddForm] = useState(false);
  const [deptEmailInput, setDeptEmailInput] = useState(partsDepartmentEmail);

  const [newOrderId, setNewOrderId] = useState<string>('');
  const [newReqNumber, setNewReqNumber] = useState<string>('');
  const [newDescription, setNewDescription] = useState<string>('');
  const [newManufacturerRef, setNewManufacturerRef] = useState<string>('');
  const [newQuantity, setNewQuantity] = useState<number>(1);
  const [newStatus, setNewStatus] = useState<RequestedPartStatus>('Pedida ao Dept. Peças');
  const [newNotes, setNewNotes] = useState<string>('');
  const [copiedLabel, setCopiedLabel] = useState<string>('');

  useEffect(() => {
    setDeptEmailInput(partsDepartmentEmail);
  }, [partsDepartmentEmail]);

  const allEntries = useMemo<PartsDeptExportEntry[]>(() => {
    const list: PartsDeptExportEntry[] = [];
    for (const order of orders) {
      for (const part of order.requestedParts ?? []) {
        list.push({
          order,
          part,
          technicianLabel: formatOrderTechniciansLabel(order, technicians),
        });
      }
    }
    return list.sort((a, b) => b.part.updatedAt.localeCompare(a.part.updatedAt));
  }, [orders, technicians]);

  const counts = useMemo(() => {
    let pendentesPedido = 0;
    let emTransito = 0;
    let paraDevolver = 0;
    let fechados = 0;
    for (const { part } of allEntries) {
      if (part.status === 'Pedida ao Dept. Peças' || (part.status as string) === 'Por Pedir') {
        pendentesPedido++;
      } else if (
        part.status === 'Pronta para Levantamento' ||
        part.status === 'Entregue ao Técnico'
      ) {
        emTransito++;
      } else if (part.status === 'Para Devolver ao Dept. Peças') {
        paraDevolver++;
      } else {
        fechados++;
      }
    }
    return { pendentesPedido, emTransito, paraDevolver, fechados };
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEntries.filter(({ order, part, technicianLabel }) => {
      if (filterGroup === 'PendentesPedido') {
        if (part.status !== 'Pedida ao Dept. Peças' && (part.status as string) !== 'Por Pedir') {
          return false;
        }
      } else if (filterGroup === 'EmTransito') {
        if (
          part.status !== 'Pronta para Levantamento' &&
          part.status !== 'Entregue ao Técnico'
        ) {
          return false;
        }
      } else if (filterGroup === 'ParaDevolver') {
        if (part.status !== 'Para Devolver ao Dept. Peças') return false;
      } else if (filterGroup === 'Fechados') {
        if (part.status !== 'Aplicada na OT' && part.status !== 'Devolvida ao Dept. Peças') {
          return false;
        }
      } else if (filterGroup !== 'Todos') {
        if (part.status !== filterGroup) return false;
      }

      if (!q) return true;
      return (
        part.requisitionNumber.toLowerCase().includes(q) ||
        part.description.toLowerCase().includes(q) ||
        part.manufacturerRef.toLowerCase().includes(q) ||
        order.orderNumber.toLowerCase().includes(q) ||
        order.processRef.toLowerCase().includes(q) ||
        order.customer.name.toLowerCase().includes(q) ||
        order.equipment.brand.toLowerCase().includes(q) ||
        technicianLabel.toLowerCase().includes(q)
      );
    });
  }, [allEntries, filterGroup, searchQuery]);

  const selectableOrders = useMemo(
    () =>
      [...orders].sort((a, b) => {
        if (a.status === 'Concluído' && b.status !== 'Concluído') return 1;
        if (a.status !== 'Concluído' && b.status === 'Concluído') return -1;
        return b.orderNumber.localeCompare(a.orderNumber);
      }),
    [orders]
  );

  const openAddForm = () => {
    setNewOrderId(selectableOrders[0]?.id ?? '');
    setNewReqNumber(getNextRequisitionSuggestion(orders));
    setNewDescription('');
    setNewManufacturerRef('');
    setNewQuantity(1);
    setNewStatus('Pedida ao Dept. Peças');
    setNewNotes('');
    setShowAddForm(true);
  };

  const commitDeptEmail = () => {
    const trimmed = deptEmailInput.trim();
    if (trimmed !== partsDepartmentEmail && onSavePartsDepartmentEmail) {
      onSavePartsDepartmentEmail(trimmed);
    }
    return trimmed;
  };

  const saveNewRequisition = (sendByEmail: boolean) => {
    const targetOrder = orders.find((o) => o.id === newOrderId);
    if (!targetOrder || !newDescription.trim()) return;
    const recipient = commitDeptEmail();
    const now = new Date().toISOString();
    const finalStatus: RequestedPartStatus = sendByEmail ? 'Pedida ao Dept. Peças' : newStatus;
    const nextPart: WorkOrderRequestedPart = {
      id: `reqp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      requisitionNumber: newReqNumber.trim(),
      description: newDescription.trim(),
      manufacturerRef: newManufacturerRef.trim(),
      quantity: Math.max(1, newQuantity || 1),
      status: finalStatus,
      notes: newNotes.trim() || undefined,
      updatedAt: now,
    };
    onUpdateOrder({
      ...targetOrder,
      requestedParts: [...(targetOrder.requestedParts ?? []), nextPart],
    });
    setShowAddForm(false);

    if (sendByEmail) {
      const entry: PartsDeptExportEntry = {
        order: targetOrder,
        part: nextPart,
        technicianLabel: formatOrderTechniciansLabel(targetOrder, technicians),
      };
      const payload = buildPartsDepartmentEmailData([entry], 'request', recipient);
      triggerMailto(payload.mailtoUrl);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(payload.body).catch(() => undefined);
      }
      onPartsEmailReady?.(payload);
      onNotifyToast?.(
        `Requisição ${nextPart.requisitionNumber || nextPart.description} registada e aberta para envio ao Departamento de Peças.`
      );
    } else {
      onNotifyToast?.(
        `Requisição ${nextPart.requisitionNumber || nextPart.description} adicionada à ${targetOrder.orderNumber}.`
      );
    }
  };

  const handleAddPartToOrder = (e: React.FormEvent) => {
    e.preventDefault();
    saveNewRequisition(false);
  };

  const updateRequestedPart = (
    order: WorkOrder,
    partId: string,
    patch: Partial<WorkOrderRequestedPart>
  ) => {
    const now = new Date().toISOString();
    const nextParts = (order.requestedParts ?? []).map((p) =>
      p.id === partId ? { ...p, ...patch, updatedAt: now } : p
    );
    onUpdateOrder({
      ...order,
      requestedParts: nextParts,
    });
  };

  const removeRequestedPart = (order: WorkOrder, partId: string) => {
    const nextParts = (order.requestedParts ?? []).filter((p) => p.id !== partId);
    onUpdateOrder({
      ...order,
      requestedParts: nextParts.length > 0 ? nextParts : undefined,
    });
  };

  const requestExportEntries = useMemo(() => {
    const pending = allEntries.filter(
      (e) => e.part.status === 'Pedida ao Dept. Peças' || (e.part.status as string) === 'Por Pedir'
    );
    return pending.length > 0 ? pending : filteredEntries;
  }, [allEntries, filteredEntries]);

  const returnExportEntries = useMemo(
    () => allEntries.filter((e) => e.part.status === 'Para Devolver ao Dept. Peças'),
    [allEntries]
  );

  const handleSendEntriesByEmail = (
    entries: PartsDeptExportEntry[],
    mode: 'request' | 'return'
  ) => {
    if (entries.length === 0) return;
    const recipient = commitDeptEmail();
    const payload = buildPartsDepartmentEmailData(entries, mode, recipient);
    triggerMailto(payload.mailtoUrl);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(payload.body).catch(() => undefined);
    }
    onPartsEmailReady?.(payload);
    onNotifyToast?.(
      mode === 'return'
        ? 'Email de devolução preparado para o Departamento de Peças.'
        : 'Pedido preparado por email para o Departamento de Peças.'
    );
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(label);
      onNotifyToast?.(`${label} copiada para a área de transferência.`);
      window.setTimeout(() => setCopiedLabel(''), 2500);
    } catch {
      onNotifyToast?.('Não foi possível copiar automaticamente.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Cartões KPI do Departamento de Peças */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() =>
            setFilterGroup((prev) => (prev === 'PendentesPedido' ? 'Todos' : 'PendentesPedido'))
          }
          className={`rounded-xl border p-4 text-left shadow-xs transition-colors cursor-pointer ${
            filterGroup === 'PendentesPedido'
              ? 'border-[#164E87] bg-blue-50/90 ring-1 ring-[#164E87]/15'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-slate-600">Pedidas ao Dept. Peças</p>
          <p className="mt-1.5 text-2xl font-bold text-[#164E87] tabular-nums">
            {counts.pendentesPedido}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilterGroup((prev) => (prev === 'EmTransito' ? 'Todos' : 'EmTransito'))
          }
          className={`rounded-xl border p-4 text-left shadow-xs transition-colors cursor-pointer ${
            filterGroup === 'EmTransito'
              ? 'border-[#164E87] bg-blue-50/90 ring-1 ring-[#164E87]/15'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-slate-600">Prontas / Com Técnico</p>
          <p className="mt-1.5 text-2xl font-bold text-indigo-700 tabular-nums">
            {counts.emTransito}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilterGroup((prev) => (prev === 'ParaDevolver' ? 'Todos' : 'ParaDevolver'))
          }
          className={`rounded-xl border p-4 text-left shadow-xs transition-colors cursor-pointer ${
            filterGroup === 'ParaDevolver'
              ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-400/30'
              : counts.paraDevolver > 0
                ? 'border-amber-300 bg-amber-50/60 hover:border-amber-400'
                : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-amber-900">Para Devolver ao Dept. Peças</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
            {counts.paraDevolver}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilterGroup((prev) => (prev === 'Fechados' ? 'Todos' : 'Fechados'))
          }
          className={`rounded-xl border p-4 text-left shadow-xs transition-colors cursor-pointer ${
            filterGroup === 'Fechados'
              ? 'border-[#164E87] bg-blue-50/90 ring-1 ring-[#164E87]/15'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-slate-600">Aplicadas / Devolvidas</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {counts.fechados}
          </p>
        </button>
      </div>

      {/* Email do Departamento de Peças + Barra de Ferramentas */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Mail className="h-4 w-4 text-[#164E87] shrink-0" />
            <span>Emails do Departamento de Peças:</span>
          </div>
          <div className="flex items-center gap-2 flex-1 sm:max-w-lg">
            <input
              type="text"
              value={deptEmailInput}
              onChange={(e) => setDeptEmailInput(e.target.value)}
              onBlur={commitDeptEmail}
              placeholder="nuno.santos@efcis.pt, nuno.baptista@efcis.pt"
              aria-label="Emails do Departamento de Peças"
              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
            <button
              type="button"
              onClick={() => {
                const savedEmail = commitDeptEmail();
                onNotifyToast?.(
                  savedEmail
                    ? `Emails do Departamento de Peças guardados (${savedEmail}).`
                    : 'Emails do Departamento de Peças limpos.'
                );
              }}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              Guardar Emails
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar Nº Requisição, OT, peça, referência ou técnico..."
                className="w-full min-h-[42px] rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>

            <select
              aria-label="Filtrar peças por estado"
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value as PartsFilterGroup)}
              className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            >
              <option value="Todos">Todos os Estados ({allEntries.length})</option>
              <option value="PendentesPedido">Pedidas ao Dept. Peças ({counts.pendentesPedido})</option>
              <option value="EmTransito">Prontas / Com Técnico ({counts.emTransito})</option>
              <option value="ParaDevolver">Para Devolver ({counts.paraDevolver})</option>
              <option value="Fechados">Aplicadas / Devolvidas ({counts.fechados})</option>
              {REQUESTED_PART_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {orders.length > 0 && (
              <button
                type="button"
                onClick={openAddForm}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Nova Requisição
              </button>
            )}

            {requestExportEntries.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handleSendEntriesByEmail(requestExportEntries, 'request')}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-[#164E87] hover:bg-blue-100 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Enviar p/ Dept. Peças (Email)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      buildPartsDepartmentRequestText(requestExportEntries),
                      'Lista de pedidos'
                    )
                  }
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5 text-[#164E87]" />
                  {copiedLabel === 'Lista de pedidos' ? 'Copiado!' : 'Copiar Pedido'}
                </button>
              </>
            )}

            {returnExportEntries.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handleSendEntriesByEmail(returnExportEntries, 'return')}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email Devoluções ({returnExportEntries.length})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      buildPartsDepartmentReturnText(returnExportEntries),
                      'Lista de devoluções'
                    )
                  }
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {copiedLabel === 'Lista de devoluções' ? 'Copiado!' : 'Copiar Devoluções'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Formulário Rápido de Nova Requisição */}
        {showAddForm && (
          <form
            onSubmit={handleAddPartToOrder}
            className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#164E87]">
                Registar Peça a Pedir ao Departamento de Peças
              </p>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Ordem de Trabalho *
                </label>
                <select
                  required
                  value={newOrderId}
                  onChange={(e) => setNewOrderId(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                >
                  {selectableOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} — {o.customer.name} ({o.equipment.brand})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Nº Requisição
                </label>
                <input
                  type="text"
                  value={newReqNumber}
                  onChange={(e) => setNewReqNumber(e.target.value)}
                  placeholder="REQ-2026-001"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Descrição da Peça *
                </label>
                <input
                  type="text"
                  required
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Ex: Placa Inverter / Válvula 3 vias"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Ref. Fabricante
                </label>
                <input
                  type="text"
                  value={newManufacturerRef}
                  onChange={(e) => setNewManufacturerRef(e.target.value)}
                  placeholder="Referência"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Qtd.</label>
                <input
                  type="number"
                  min={1}
                  value={newQuantity}
                  onChange={(e) => setNewQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Estado</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as RequestedPartStatus)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {REQUESTED_PART_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-3">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Notas p/ Dept. Peças / Técnico
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Opcional"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  Guardar Requisição
                </button>
                <button
                  type="button"
                  disabled={!newDescription.trim() || !newOrderId}
                  onClick={() => saveNewRequisition(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D] disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Guardar e Enviar p/ Dept. Peças
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Lista de Peças Requisitadas / Devoluções */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs space-y-2">
          <Package className="h-8 w-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-900">
            Sem peças requisitadas ou para devolução nesta vista.
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Adicione peças necessárias através de «Nova Requisição» ou ao criar/editar qualquer
            Ordem de Trabalho.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nº Requisição</th>
                  <th className="py-3 px-4">OT & Técnico</th>
                  <th className="py-3 px-4">Equipamento</th>
                  <th className="py-3 px-4">Peça & Referência</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredEntries.map((entry) => {
                  const { order, part, technicianLabel } = entry;
                  const isReturnRow = part.status === 'Para Devolver ao Dept. Peças';
                  return (
                    <tr
                      key={`${order.id}-${part.id}`}
                      className={
                        isReturnRow
                          ? 'bg-amber-50/40 hover:bg-amber-50/70'
                          : 'hover:bg-slate-50/80'
                      }
                    >
                      <td className="py-3.5 px-4 align-top">
                        <input
                          key={`${part.id}-${part.requisitionNumber}`}
                          type="text"
                          defaultValue={part.requisitionNumber}
                          aria-label={`Nº Requisição para ${part.description}`}
                          placeholder="Nº Req..."
                          onBlur={(e) => {
                            const nextVal = e.target.value.trim();
                            if (nextVal !== part.requisitionNumber) {
                              updateRequestedPart(order, part.id, { requisitionNumber: nextVal });
                            }
                          }}
                          className="w-32 min-h-[34px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono font-semibold text-slate-900 focus:border-[#164E87] focus:outline-none"
                        />
                        <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                          {formatDatePt(part.updatedAt)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono font-semibold text-slate-900 text-xs">
                          {order.orderNumber}
                        </div>
                        <div className="text-xs text-slate-700 font-medium mt-0.5 truncate max-w-[200px]">
                          {order.customer.name}
                        </div>
                        <div className="text-[11px] text-[#164E87] font-medium mt-0.5">
                          Téc.: {technicianLabel}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-xs">
                        <div className="font-semibold text-slate-900">{order.equipment.brand}</div>
                        <div className="text-slate-600">{order.equipment.type}</div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {order.equipment.outdoorModel || order.equipment.indoorModel || '—'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-semibold text-slate-900 text-xs">
                          {part.description}{' '}
                          <span className="font-mono text-slate-600">× {part.quantity}</span>
                        </div>
                        {part.manufacturerRef && (
                          <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                            Ref.: {part.manufacturerRef}
                          </div>
                        )}
                        {part.notes && (
                          <div className="text-[11px] text-slate-600 mt-0.5">Obs.: {part.notes}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <select
                          aria-label={`Estado da peça ${part.description}`}
                          value={part.status}
                          onChange={(e) =>
                            updateRequestedPart(order, part.id, {
                              status: e.target.value as RequestedPartStatus,
                            })
                          }
                          className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs cursor-pointer focus:outline-none ${getRequestedPartStatusStyle(
                            part.status
                          )}`}
                        >
                          {REQUESTED_PART_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          {part.status === 'Pedida ao Dept. Peças' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateRequestedPart(order, part.id, {
                                  status: 'Pronta para Levantamento',
                                })
                              }
                              className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Pronta
                            </button>
                          )}
                          {part.status === 'Pronta para Levantamento' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateRequestedPart(order, part.id, {
                                  status: 'Entregue ao Técnico',
                                })
                              }
                              className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#164E87] hover:bg-blue-100 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Entregue
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              handleSendEntriesByEmail(
                                [entry],
                                isReturnRow ? 'return' : 'request'
                              )
                            }
                            title={
                              isReturnRow
                                ? 'Enviar aviso de devolução por email para o Dept. Peças'
                                : 'Enviar pedido por email para o Dept. Peças'
                            }
                            className={`min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                              isReturnRow
                                ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                                : 'border-blue-200 bg-blue-50 text-[#164E87] hover:bg-blue-100'
                            }`}
                          >
                            <Send className="h-3.5 w-3.5" />
                            Enviar p/ Dept. Peças
                          </button>
                          {isReturnRow && (
                            <button
                              type="button"
                              onClick={() =>
                                updateRequestedPart(order, part.id, {
                                  status: 'Devolvida ao Dept. Peças',
                                })
                              }
                              className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-900 hover:bg-purple-100 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Confirmar Devolvida
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditOrder(order)}
                            className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Abrir OT
                          </button>
                          <button
                            type="button"
                            aria-label={`Remover peça ${part.description}`}
                            onClick={() => removeRequestedPart(order, part.id)}
                            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
