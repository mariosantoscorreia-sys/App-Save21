import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  BILLING_CATEGORIES,
  BillingCategory,
  BillingLineItem,
  BillingSheet,
  BillingStatus,
  BillingUnit,
  PricingCatalog,
  Technician,
  WorkOrder,
} from '../types';
import { DEFAULT_PRICING_CATALOG } from '../data/defaults';
import {
  BILLING_UNITS,
  PAYMENT_TERMS_OPTIONS,
  VAT_RATES,
  buildBillingLinesFromOrder,
  createInitialBillingFromOrder,
  inferBillingCategory,
} from '../utils/billingDefaults';
import {
  computeBillingLineAmounts,
  computeBillingTotals,
  formatCurrencyEur,
  formatDatePt,
} from '../utils/formatters';
import { BillingStatusLabel, ServiceTypeLabel, StatusLabel } from './StatusBadge';

interface DecimalInputProps {
  id?: string;
  value: number;
  min?: number;
  max?: number;
  onValueChange: (next: number) => void;
  className?: string;
  placeholder?: string;
}

const formatDecimalForInput = (value: number): string => {
  if (!Number.isFinite(value)) return '0';
  return String(value).replace('.', ',');
};

const DecimalInput: React.FC<DecimalInputProps> = ({
  id,
  value,
  min = 0,
  max,
  onValueChange,
  className,
  placeholder,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatDecimalForInput(value));

  const displayValue = isFocused ? draft : formatDecimalForInput(value);

  const clampValue = (num: number): number => {
    let clamped = Math.max(min, num);
    if (typeof max === 'number') {
      clamped = Math.min(max, clamped);
    }
    return clamped;
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={displayValue}
      placeholder={placeholder}
      onFocus={(e) => {
        setIsFocused(true);
        setDraft(formatDecimalForInput(value));
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === '') {
          setDraft('');
          onValueChange(clampValue(0));
          return;
        }
        // Aceita dígitos com uma única vírgula ou ponto decimal
        if (!/^\d*([.,]\d*)?$/.test(raw)) {
          return;
        }
        setDraft(raw);
        const normalized = raw.replace(',', '.');
        if (normalized === '.' || normalized.endsWith('.')) {
          const partial = parseFloat(normalized.slice(0, -1));
          if (Number.isFinite(partial)) {
            onValueChange(clampValue(partial));
          }
          return;
        }
        const parsed = parseFloat(normalized);
        if (Number.isFinite(parsed)) {
          onValueChange(clampValue(parsed));
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        const parsed = parseFloat(draft.replace(',', '.'));
        const finalValue = Number.isFinite(parsed) ? clampValue(parsed) : clampValue(0);
        onValueChange(finalValue);
        setDraft(formatDecimalForInput(finalValue));
      }}
      className={className}
    />
  );
};

interface BillingSheetEditorProps {
  order: WorkOrder;
  technician?: Technician;
  nextBillingNumber: string;
  catalog?: PricingCatalog;
  onSaveDraft: (updatedOrder: WorkOrder) => void;
  onEmitAndViewPdf: (updatedOrder: WorkOrder) => void;
  onViewServiceReportPdf: (order: WorkOrder) => void;
  onBack: () => void;
}

export const BillingSheetEditor: React.FC<BillingSheetEditorProps> = ({
  order,
  technician,
  nextBillingNumber,
  catalog = DEFAULT_PRICING_CATALOG,
  onSaveDraft,
  onEmitAndViewPdf,
  onViewServiceReportPdf,
  onBack,
}) => {
  const initialBilling = useMemo(
    () => order.billing ?? createInitialBillingFromOrder(order, nextBillingNumber, catalog),
    [order, nextBillingNumber, catalog]
  );

  const [billingNumber, setBillingNumber] = useState(initialBilling.billingNumber);
  const [issueDate, setIssueDate] = useState(initialBilling.issueDate);
  const [status, setStatus] = useState<BillingStatus>(initialBilling.status);
  const [billToName, setBillToName] = useState(initialBilling.billToName);
  const [billToNif, setBillToNif] = useState(initialBilling.billToNif);
  const [billToAddress, setBillToAddress] = useState(initialBilling.billToAddress);
  const [billToPostalCode, setBillToPostalCode] = useState(initialBilling.billToPostalCode);
  const [billToCity, setBillToCity] = useState(initialBilling.billToCity);
  const [billToEmail, setBillToEmail] = useState(initialBilling.billToEmail);
  const [purchaseOrderRef, setPurchaseOrderRef] = useState(
    initialBilling.purchaseOrderRef ?? ''
  );
  const [paymentTerms, setPaymentTerms] = useState(initialBilling.paymentTerms);
  const [notes, setNotes] = useState(initialBilling.notes);
  const [lines, setLines] = useState<BillingLineItem[]>(initialBilling.lines);
  const [validationError, setValidationError] = useState('');

  const totals = useMemo(() => computeBillingTotals(lines), [lines]);

  const handleAddLine = (preset?: Partial<BillingLineItem>) => {
    setLines((prev) => [
      ...prev,
      {
        id: `bill-${Date.now()}-${prev.length}`,
        category: preset?.category ?? 'Peças e Materiais de Reparação',
        description: preset?.description ?? '',
        reference: preset?.reference ?? '',
        unit: preset?.unit ?? 'un',
        quantity: preset?.quantity ?? 1,
        unitPrice: preset?.unitPrice ?? 0,
        discountPct: preset?.discountPct ?? 0,
        vatRate: preset?.vatRate ?? 23,
      },
    ]);
  };

  const handleUpdateLine = <K extends keyof BillingLineItem>(
    id: string,
    field: K,
    value: BillingLineItem[K]
  ) => {
    setLines((prev) =>
      prev.map((line) => (line.id === id ? { ...line, [field]: value } : line))
    );
  };

  const handleRemoveLine = (id: string) => {
    setLines((prev) => prev.filter((line) => line.id !== id));
  };

  const handleReimportFromReport = () => {
    const freshLines = buildBillingLinesFromOrder(order, catalog);
    setLines(freshLines);
    setValidationError('');
  };

  const buildUpdatedOrder = (targetStatus?: BillingStatus): WorkOrder => {
    const cleanLines = lines.filter((line) => line.description.trim() !== '');
    const billing: BillingSheet = {
      billingNumber: billingNumber.trim() || nextBillingNumber,
      issueDate,
      status: targetStatus ?? status,
      billToName: billToName.trim(),
      billToNif: billToNif.trim(),
      billToAddress: billToAddress.trim(),
      billToPostalCode: billToPostalCode.trim(),
      billToCity: billToCity.trim(),
      billToEmail: billToEmail.trim(),
      purchaseOrderRef: purchaseOrderRef.trim(),
      paymentTerms,
      notes: notes.trim(),
      lines: cleanLines,
      updatedAt: new Date().toISOString(),
    };

    return {
      ...order,
      billing,
    };
  };

  const validateBeforeEmit = (): boolean => {
    if (!billToName.trim()) {
      setValidationError('Indique o nome ou razão social da entidade a faturar.');
      return false;
    }
    const cleanLines = lines.filter((l) => l.description.trim() !== '');
    if (cleanLines.length === 0) {
      setValidationError('Adicione pelo menos uma linha de serviço ou material para faturação.');
      return false;
    }
    setValidationError('');
    return true;
  };

  const handleSaveDraftClick = () => {
    if (!billToName.trim()) {
      setValidationError('Indique o nome da entidade a faturar.');
      return;
    }
    setValidationError('');
    onSaveDraft(buildUpdatedOrder());
  };

  const handleEmitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBeforeEmit()) return;
    const nextStatus: BillingStatus = status === 'Faturada' ? 'Faturada' : 'Emitida';
    onEmitAndViewPdf(buildUpdatedOrder(nextStatus));
  };

  const report = order.report;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-5 sm:py-6 pb-20 space-y-5">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao Painel
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          {report && (
            <button
              type="button"
              onClick={() => onViewServiceReportPdf(order)}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-[#164E87]" />
              Ver Folha do Técnico (A4)
            </button>
          )}
          <div className="text-right pl-2">
            <p className="text-xs font-mono text-slate-500 tabular-nums">
              {order.orderNumber} · {order.processRef}
            </p>
            <p className="text-sm font-bold font-mono text-[#164E87] tabular-nums">
              {billingNumber}
            </p>
          </div>
        </div>
      </div>

      {/* Cabeçalho e Resumo da Folha Técnica Executada */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                Folha de Faturação de Serviço
              </h1>
              <BillingStatusLabel status={status} />
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {order.customer.name} · {order.equipment.brand} {order.equipment.type} (
              <span className="font-mono">
                {order.equipment.outdoorModel || order.equipment.indoorModel || '—'}
              </span>
              )
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <StatusLabel status={order.status} />
            <ServiceTypeLabel serviceType={order.serviceType} />
          </div>
        </div>

        {/* Resumo do que o Técnico fez na Folha de Serviço */}
        {report ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold uppercase tracking-wider text-[#164E87]">
                Dados Importados da Folha do Técnico
              </p>
              <button
                type="button"
                onClick={handleReimportFromReport}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#164E87]" />
                Reimportar Linhas do Técnico
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div>
                <span className="text-slate-500 block">Técnico:</span>
                <span className="font-semibold text-slate-900">
                  {technician?.name || 'Não atribuído'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Data & Tempo Acção:</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatDatePt(report.actionDate || order.scheduledDate)} ·{' '}
                  {report.actionDurationHours || '—'} h.min
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Deslocação:</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {report.distanceKm ?? 0} km
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Garantia no Local:</span>
                <span
                  className={`font-semibold ${
                    report.warrantyValidation === 'Não Elegível'
                      ? 'text-red-700'
                      : 'text-blue-900'
                  }`}
                >
                  {report.warrantyValidation}
                </span>
              </div>
            </div>

            {report.technicalNotes && (
              <p className="text-slate-700 border-t border-slate-200 pt-2 leading-relaxed">
                <strong className="text-slate-900">Relatório técnico:</strong>{' '}
                {report.technicalNotes}
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Esta ordem ainda não tem folha de serviço preenchida pelo técnico. Pode preparar a
            folha de faturação manualmente abaixo ou aguardar o registo técnico.
          </div>
        )}
      </section>

      <form onSubmit={handleEmitSubmit} className="space-y-5">
        {/* 1. Dados Fiscais e Documento */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-[#164E87] uppercase tracking-wider">
            1. Dados de Faturação e Entidade
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nº Folha Faturação
              </label>
              <input
                type="text"
                value={billingNumber}
                onChange={(e) => setBillingNumber(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono font-semibold tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data de Emissão
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Estado da Faturação
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BillingStatus)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
              >
                <option value="Rascunho">Rascunho</option>
                <option value="Emitida">Emitida (Para Faturar)</option>
                <option value="Faturada">Faturada</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ref. Adjudicação / PO
              </label>
              <input
                type="text"
                value={purchaseOrderRef}
                onChange={(e) => setPurchaseOrderRef(e.target.value)}
                placeholder="Ex: PROC-2026-001"
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Entidade / Cliente a Faturar *
              </label>
              <input
                type="text"
                required
                value={billToName}
                onChange={(e) => setBillToName(e.target.value)}
                placeholder="Nome completo ou denominação social"
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                NIF / NIPC
              </label>
              <input
                type="text"
                value={billToNif}
                onChange={(e) => setBillToNif(e.target.value)}
                placeholder="Ex: 509 123 456"
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Morada de Faturação
              </label>
              <input
                type="text"
                value={billToAddress}
                onChange={(e) => setBillToAddress(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cód. Postal
                </label>
                <input
                  type="text"
                  value={billToPostalCode}
                  onChange={(e) => setBillToPostalCode(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Localidade
                </label>
                <input
                  type="text"
                  value={billToCity}
                  onChange={(e) => setBillToCity(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email para Envio de Fatura
              </label>
              <input
                type="email"
                value={billToEmail}
                onChange={(e) => setBillToEmail(e.target.value)}
                placeholder="faturacao@cliente.pt"
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Condições de Pagamento
              </label>
              <select
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {PAYMENT_TERMS_OPTIONS.map((term) => (
                  <option key={term} value={term}>
                    {term}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* 2. Discriminação de Serviços e Materiais */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-sm font-bold text-[#164E87] uppercase tracking-wider">
                2. Discriminação de Serviços e Materiais
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                1. Mão de Obra Técnica AVAC · 2. Deslocação de Viatura Técnica · 3. Peças e Materiais de Reparação
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleAddLine()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Adicionar Linha
            </button>
          </div>

          {/* Atalhos rápidos por categoria */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Adicionar por secção:</span>
            <button
              type="button"
              onClick={() =>
                handleAddLine({
                  category: 'Mão de Obra Técnica AVAC',
                  description: 'Mão de Obra Técnica AVAC — Intervenção / Diagnóstico',
                  reference: 'MO-AVAC',
                  unit: 'h',
                  quantity: 1,
                  unitPrice: catalog.laborHourlyRate ?? 45,
                  vatRate: 23,
                })
              }
              className="min-h-[34px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              + 1. Mão de Obra Técnica AVAC
            </button>
            <button
              type="button"
              onClick={() =>
                handleAddLine({
                  category: 'Deslocação de Viatura Técnica',
                  description: 'Deslocação de Viatura Técnica ao Local',
                  reference: 'DESL-FIX',
                  unit: 'serv',
                  quantity: 1,
                  unitPrice: catalog.travelFixedRate ?? 35,
                  vatRate: 23,
                })
              }
              className="min-h-[34px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              + 2. Deslocação de Viatura Técnica
            </button>
            <button
              type="button"
              onClick={() =>
                handleAddLine({
                  category: 'Peças e Materiais de Reparação',
                  description: 'Peças e Consumíveis de Reparação',
                  reference: 'MAT-REP',
                  unit: 'un',
                  quantity: 1,
                  unitPrice: 0,
                  vatRate: 23,
                })
              }
              className="min-h-[34px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              + 3. Peças e Materiais de Reparação
            </button>

            {catalog.commonParts.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const chosen = catalog.commonParts.find((p) => p.id === e.target.value);
                  if (!chosen) return;
                  handleAddLine({
                    category: 'Peças e Materiais de Reparação',
                    description: chosen.description,
                    reference: chosen.reference,
                    unit: chosen.unit,
                    quantity: 1,
                    unitPrice: chosen.unitPrice,
                    vatRate: 23,
                  });
                }}
                aria-label="Adicionar artigo do preçário"
                className="min-h-[34px] rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-900 cursor-pointer"
              >
                <option value="">+ Artigo do Preçário...</option>
                {catalog.commonParts.map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.description} ({formatCurrencyEur(part.unitPrice)}/{part.unit})
                  </option>
                ))}
              </select>
            )}
          </div>

          {lines.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              Sem linhas adicionadas. Prima &ldquo;Adicionar Linha&rdquo; ou utilize um dos atalhos
              acima.
            </div>
          ) : (
            <div className="space-y-3">
              {lines.map((line, idx) => {
                const lineCategory = inferBillingCategory(line);
                const lineNet = computeBillingLineAmounts(line).net;

                return (
                  <div
                    key={line.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
                  >
                    {/* Linha 1: Categoria, Descrição e Referência */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap">
                          Secção / Categoria
                        </label>
                        <select
                          value={lineCategory}
                          onChange={(e) =>
                            handleUpdateLine(
                              line.id,
                              'category',
                              e.target.value as BillingCategory
                            )
                          }
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#164E87]"
                        >
                          {BILLING_CATEGORIES.map((cat, catIdx) => (
                            <option key={cat} value={cat}>
                              {catIdx + 1}. {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap">
                          #{idx + 1} Descrição do Serviço / Material
                        </label>
                        <input
                          type="text"
                          value={line.description}
                          onChange={(e) =>
                            handleUpdateLine(line.id, 'description', e.target.value)
                          }
                          placeholder="Descrição para fatura..."
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap">
                          Ref.
                        </label>
                        <input
                          type="text"
                          value={line.reference ?? ''}
                          onChange={(e) =>
                            handleUpdateLine(line.id, 'reference', e.target.value)
                          }
                          placeholder="Cód."
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>

                    {/* Linha 2: Valores numéricos com largura folgada + Total e Remover */}
                    <div className="pt-2.5 border-t border-slate-200/80 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 flex-1">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap">
                            Unid.
                          </label>
                          <select
                            value={line.unit}
                            onChange={(e) =>
                              handleUpdateLine(line.id, 'unit', e.target.value as BillingUnit)
                            }
                            className="w-full min-w-[84px] min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium"
                          >
                            {BILLING_UNITS.map((u) => (
                              <option key={u.value} value={u.value}>
                                {u.value}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap">
                            Qtd.
                          </label>
                          <DecimalInput
                            value={line.quantity}
                            min={0}
                            onValueChange={(next) =>
                              handleUpdateLine(line.id, 'quantity', next)
                            }
                            placeholder="0"
                            className="w-full min-w-[92px] min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap">
                            Preço (€)
                          </label>
                          <DecimalInput
                            value={line.unitPrice}
                            min={0}
                            onValueChange={(next) =>
                              handleUpdateLine(line.id, 'unitPrice', next)
                            }
                            placeholder="0,00"
                            className="w-full min-w-[108px] min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`disc-${line.id}`}
                            className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap"
                          >
                            Desconto (%)
                          </label>
                          <DecimalInput
                            id={`disc-${line.id}`}
                            value={line.discountPct}
                            min={0}
                            max={100}
                            onValueChange={(next) =>
                              handleUpdateLine(line.id, 'discountPct', next)
                            }
                            placeholder="0"
                            className="w-full min-w-[88px] min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-1">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap">
                            IVA %
                          </label>
                          <select
                            value={line.vatRate}
                            onChange={(e) =>
                              handleUpdateLine(line.id, 'vatRate', Number(e.target.value))
                            }
                            className="w-full min-w-[88px] min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                          >
                            {VAT_RATES.map((rate) => (
                              <option key={rate} value={rate}>
                                {rate}%
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0 pt-1 lg:pt-0">
                        <div className="text-left lg:text-right">
                          <p className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                            Total Linha (s/ IVA)
                          </p>
                          <p className="font-mono text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatCurrencyEur(lineNet)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(line.id)}
                          aria-label="Remover linha"
                          title="Remover linha"
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Observações e Resumo Financeiro */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-[#164E87] uppercase tracking-wider">
              3. Observações de Faturação
            </h2>
            <textarea
              rows={5}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas administrativas, referência do relatório técnico, isenção de IVA ou instruções para emissão de fatura..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-[#164E87] uppercase tracking-wider border-b border-slate-200 pb-2">
                Resumo de Faturação
              </h2>
              <dl className="text-sm space-y-1.5 tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <dt>Subtotal Ilíquido:</dt>
                  <dd className="font-mono">{formatCurrencyEur(totals.grossSubtotal)}</dd>
                </div>
                {totals.totalDiscount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <dt>Descontos:</dt>
                    <dd className="font-mono text-red-700">
                      -{formatCurrencyEur(totals.totalDiscount)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between text-slate-800 font-medium">
                  <dt>Base Tributável (s/ IVA):</dt>
                  <dd className="font-mono">{formatCurrencyEur(totals.netSubtotal)}</dd>
                </div>
                {totals.vatBreakdown.map((row) => (
                  <div key={row.rate} className="flex justify-between text-xs text-slate-500">
                    <dt>IVA ({row.rate}% s/ {formatCurrencyEur(row.base)}):</dt>
                    <dd className="font-mono">{formatCurrencyEur(row.vat)}</dd>
                  </div>
                ))}
                <div className="flex justify-between text-slate-800 font-medium pt-1 border-t border-slate-100">
                  <dt>Total IVA:</dt>
                  <dd className="font-mono">{formatCurrencyEur(totals.totalVat)}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50 text-slate-900 p-3.5 flex items-center justify-between gap-2 tabular-nums">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#164E87]">
                Total a Faturar
              </span>
              <span className="text-xl font-bold font-mono text-[#164E87]">
                {formatCurrencyEur(totals.grandTotal)}
              </span>
            </div>
          </div>
        </section>

        {validationError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {validationError}
          </div>
        )}

        {/* Botões de Ação */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={handleSaveDraftClick}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Guardar Faturação
          </button>

          <button
            type="submit"
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#164E87] px-4 py-3 text-sm font-semibold text-white hover:bg-[#123F6D] shadow-xs cursor-pointer"
          >
            {status === 'Faturada' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Receipt className="h-4 w-4" />
            )}
            Emitir & Ver Folha de Faturação (A4)
          </button>
        </div>
      </form>
    </div>
  );
};
