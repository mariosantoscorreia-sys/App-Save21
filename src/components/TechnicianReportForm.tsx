import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  History,
  Package,
  PackageCheck,
  PenTool,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { createEmptyReport } from '../data/defaults';
import {
  CLIENT_PRESENCE_OPTIONS,
  ClientPresence,
  FieldOutcome,
  FluorinatedGasType,
  GAS_TYPES,
  INDOOR_SPARES_OPTIONS,
  IndoorSpareType,
  OUTDOOR_SPARES_OPTIONS,
  OutdoorSpareType,
  ReportedEquipmentLine,
  RequestedPartStatus,
  SAVE21_WORK_CATEGORIES,
  Save21WorkCategory,
  ServicePart,
  ServicePhotos,
  ServiceReport,
  Technician,
  WorkOrder,
  WorkOrderRequestedPart,
} from '../types';
import { getEquipmentHistory } from '../utils/equipmentHistory';
import {
  calculateDurationHHMM,
  compressImageFile,
  formatDatePt,
  formatDurationLabel,
  getCurrentTimeHHMM,
} from '../utils/formatters';
import { getRequestedPartStatusStyle } from './PartsDepartmentTab';
import { SignaturePad } from './SignaturePad';
import { ServiceTypeLabel, StatusLabel } from './StatusBadge';

interface TechnicianReportFormProps {
  order: WorkOrder;
  allOrders?: WorkOrder[];
  technician?: Technician;
  onSaveDraft: (updatedOrder: WorkOrder) => void;
  onFinalize: (updatedOrder: WorkOrder) => void;
  onBack: () => void;
}

export const TechnicianReportForm: React.FC<TechnicianReportFormProps> = ({
  order,
  allOrders = [],
  technician,
  onSaveDraft,
  onFinalize,
  onBack,
}) => {
  const initialReport = order.report ?? createEmptyReport(order);
  const [showHistory, setShowHistory] = useState(false);

  const [actionDate, setActionDate] = useState(
    initialReport.actionDate || order.scheduledDate || new Date().toISOString().split('T')[0]
  );
  const [siteName, setSiteName] = useState(initialReport.siteName ?? order.customer.name);
  const [clientPresentAtSite, setClientPresentAtSite] = useState<ClientPresence>(
    initialReport.clientPresentAtSite ?? 'Sim'
  );
  const [workCategory, setWorkCategory] = useState<Save21WorkCategory>(
    initialReport.workCategory ?? 'Reparação em Garantia'
  );
  const [arrivalTime, setArrivalTime] = useState(
    initialReport.arrivalTime || getCurrentTimeHHMM()
  );
  const [departureTime, setDepartureTime] = useState(initialReport.departureTime || '');
  const [actionDurationHours, setActionDurationHours] = useState(() => {
    const arr = initialReport.arrivalTime || getCurrentTimeHHMM();
    const dep = initialReport.departureTime || '';
    const auto = calculateDurationHHMM(arr, dep);
    return auto || initialReport.actionDurationHours || '';
  });

  const handleArrivalChange = (nextArrival: string) => {
    setArrivalTime(nextArrival);
    const calc = calculateDurationHHMM(nextArrival, departureTime);
    if (calc) setActionDurationHours(calc);
    else if (departureTime) setActionDurationHours('');
  };

  const handleDepartureChange = (nextDeparture: string) => {
    setDepartureTime(nextDeparture);
    const calc = calculateDurationHHMM(arrivalTime, nextDeparture);
    if (calc) setActionDurationHours(calc);
    else if (!nextDeparture || calc === '') setActionDurationHours('');
  };
  const [distanceKm, setDistanceKm] = useState<number>(initialReport.distanceKm ?? 10);

  const [warrantyValidation, setWarrantyValidation] = useState<'Elegível' | 'Não Elegível'>(
    initialReport.warrantyValidation
  );
  const [warrantyJustification, setWarrantyJustification] = useState(
    initialReport.warrantyJustification
  );
  const [confirmedSerialNumber, setConfirmedSerialNumber] = useState(
    initialReport.confirmedSerialNumber || order.equipment.serialNumber
  );
  const [confirmedErrorCode, setConfirmedErrorCode] = useState(
    initialReport.confirmedErrorCode || order.reportedErrorCode
  );

  const equipmentHistory = useMemo(
    () =>
      getEquipmentHistory(allOrders, {
        id: order.id,
        serialNumber: confirmedSerialNumber || order.equipment.serialNumber,
        customerName: order.customer.name,
      }),
    [allOrders, order.id, confirmedSerialNumber, order.equipment.serialNumber, order.customer.name]
  );

  const [reportedEquipments, setReportedEquipments] = useState<ReportedEquipmentLine[]>(
    initialReport.reportedEquipments?.length
      ? initialReport.reportedEquipments
      : [
          {
            model: order.equipment.outdoorModel || order.equipment.indoorModel || '',
            serialNumber: order.equipment.serialNumber || '',
          },
        ]
  );

  const [sparesIndoor, setSparesIndoor] = useState<IndoorSpareType[]>(() =>
    (initialReport.sparesIndoor ?? []).filter((s) =>
      (INDOOR_SPARES_OPTIONS as readonly string[]).includes(s)
    )
  );
  const [customIndoorSpare, setCustomIndoorSpare] = useState<string>(() =>
    (initialReport.sparesIndoor ?? [])
      .filter((s) => !(INDOOR_SPARES_OPTIONS as readonly string[]).includes(s))
      .join(', ')
  );
  const [otherIndoorOpen, setOtherIndoorOpen] = useState<boolean>(() =>
    (initialReport.sparesIndoor ?? []).some(
      (s) => !(INDOOR_SPARES_OPTIONS as readonly string[]).includes(s)
    )
  );

  const [sparesOutdoor, setSparesOutdoor] = useState<OutdoorSpareType[]>(() =>
    (initialReport.sparesOutdoor ?? []).filter((s) =>
      (OUTDOOR_SPARES_OPTIONS as readonly string[]).includes(s)
    )
  );
  const [customOutdoorSpare, setCustomOutdoorSpare] = useState<string>(() =>
    (initialReport.sparesOutdoor ?? [])
      .filter((s) => !(OUTDOOR_SPARES_OPTIONS as readonly string[]).includes(s))
      .join(', ')
  );
  const [otherOutdoorOpen, setOtherOutdoorOpen] = useState<boolean>(() =>
    (initialReport.sparesOutdoor ?? []).some(
      (s) => !(OUTDOOR_SPARES_OPTIONS as readonly string[]).includes(s)
    )
  );

  const [fluorinatedGas, setFluorinatedGas] = useState(initialReport.fluorinatedGas);
  const [photos, setPhotos] = useState<ServicePhotos>(initialReport.photos);
  const [parts, setParts] = useState<ServicePart[]>(initialReport.parts);
  const [requestedParts, setRequestedParts] = useState<WorkOrderRequestedPart[]>(
    order.requestedParts ?? []
  );
  const [showUnrequestedSpares, setShowUnrequestedSpares] = useState<boolean>(
    () =>
      (order.requestedParts?.length ?? 0) === 0 ||
      (initialReport.sparesIndoor?.length ?? 0) > 0 ||
      (initialReport.sparesOutdoor?.length ?? 0) > 0
  );
  const [outcome, setOutcome] = useState<FieldOutcome>(initialReport.outcome);
  const [observations, setObservations] = useState(initialReport.observations ?? '');
  const [technicalNotes, setTechnicalNotes] = useState(initialReport.technicalNotes);
  const [templateInsertMode, setTemplateInsertMode] = useState<'replace' | 'append'>('replace');
  const [clientSignatureDataUrl, setClientSignatureDataUrl] = useState<string | undefined>(
    initialReport.clientSignatureDataUrl
  );
  const [clientSignerName, setClientSignerName] = useState(
    initialReport.clientSignerName || order.customer.siteContact
  );
  const [technicianSignatureDataUrl, setTechnicianSignatureDataUrl] = useState<string | undefined>(
    initialReport.technicianSignatureDataUrl ?? technician?.signatureDataUrl
  );
  const [editingTechSignature, setEditingTechSignature] = useState(false);
  const [photoError, setPhotoError] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');

  const draftStorageKey = `save21_report_draft_v1_${order.id}`;
  const isFirstRenderRef = useRef(true);
  const [autoDraftSavedAt, setAutoDraftSavedAt] = useState<string>('');
  const [recoverableDraft, setRecoverableDraft] = useState<{
    savedAt: string;
    report: ServiceReport;
    requestedParts?: WorkOrderRequestedPart[];
  } | null>(() => {
    try {
      const raw = localStorage.getItem(`save21_report_draft_v1_${order.id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        savedAt?: string;
        report?: ServiceReport;
        requestedParts?: WorkOrderRequestedPart[];
      };
      if (!parsed?.savedAt || !parsed?.report) return null;
      return {
        savedAt: parsed.savedAt,
        report: parsed.report,
        requestedParts: parsed.requestedParts,
      };
    } catch {
      return null;
    }
  });

  const clearLocalDraft = () => {
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {
      // ignore storage errors
    }
    setRecoverableDraft(null);
  };

  const applyRecoverableDraft = () => {
    if (!recoverableDraft) return;
    const r = recoverableDraft.report;
    setActionDate(r.actionDate || actionDate);
    setSiteName(r.siteName ?? siteName);
    setClientPresentAtSite(r.clientPresentAtSite ?? 'Sim');
    setWorkCategory(r.workCategory ?? 'Reparação em Garantia');
    setArrivalTime(r.arrivalTime || arrivalTime);
    setDepartureTime(r.departureTime || '');
    setActionDurationHours(r.actionDurationHours || '');
    setDistanceKm(r.distanceKm ?? 0);
    setWarrantyValidation(r.warrantyValidation ?? 'Elegível');
    setWarrantyJustification(r.warrantyJustification ?? '');
    setConfirmedSerialNumber(r.confirmedSerialNumber ?? '');
    setConfirmedErrorCode(r.confirmedErrorCode ?? '');
    if (r.reportedEquipments?.length) setReportedEquipments(r.reportedEquipments);
    const nextIn = r.sparesIndoor ?? [];
    setSparesIndoor(nextIn.filter((s) => (INDOOR_SPARES_OPTIONS as readonly string[]).includes(s)));
    const customIn = nextIn.filter((s) => !(INDOOR_SPARES_OPTIONS as readonly string[]).includes(s));
    setCustomIndoorSpare(customIn.join(', '));
    setOtherIndoorOpen(customIn.length > 0);
    const nextOut = r.sparesOutdoor ?? [];
    setSparesOutdoor(
      nextOut.filter((s) => (OUTDOOR_SPARES_OPTIONS as readonly string[]).includes(s))
    );
    const customOut = nextOut.filter(
      (s) => !(OUTDOOR_SPARES_OPTIONS as readonly string[]).includes(s)
    );
    setCustomOutdoorSpare(customOut.join(', '));
    setOtherOutdoorOpen(customOut.length > 0);
    if (r.fluorinatedGas) setFluorinatedGas(r.fluorinatedGas);
    if (r.photos) setPhotos(r.photos);
    if (r.parts) setParts(r.parts);
    if (recoverableDraft.requestedParts) setRequestedParts(recoverableDraft.requestedParts);
    if (r.outcome) setOutcome(r.outcome);
    setObservations(r.observations ?? '');
    setTechnicalNotes(r.technicalNotes ?? '');
    setClientSignatureDataUrl(r.clientSignatureDataUrl);
    setClientSignerName(r.clientSignerName ?? '');
    if (r.technicianSignatureDataUrl) setTechnicianSignatureDataUrl(r.technicianSignatureDataUrl);
    setAutoDraftSavedAt(
      new Date(recoverableDraft.savedAt).toLocaleTimeString('pt-PT', {
        hour: '2-digit',
        minute: '2-digit',
      })
    );
    setRecoverableDraft(null);
  };

  const handleToggleIndoorSpare = (spare: IndoorSpareType) => {
    setSparesIndoor((prev) =>
      prev.includes(spare) ? prev.filter((item) => item !== spare) : [...prev, spare]
    );
  };

  const handleToggleOutdoorSpare = (spare: OutdoorSpareType) => {
    setSparesOutdoor((prev) =>
      prev.includes(spare) ? prev.filter((item) => item !== spare) : [...prev, spare]
    );
  };

  const handleAddEquipmentLine = () => {
    if (reportedEquipments.length >= 5) return;
    setReportedEquipments((prev) => [...prev, { model: '', serialNumber: '' }]);
  };

  const handleUpdateEquipmentLine = (
    idx: number,
    field: keyof ReportedEquipmentLine,
    value: string
  ) => {
    setReportedEquipments((prev) =>
      prev.map((line, i) => (i === idx ? { ...line, [field]: value } : line))
    );
  };

  const handleRemoveEquipmentLine = (idx: number) => {
    if (reportedEquipments.length <= 1) return;
    setReportedEquipments((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePhotoUpload = async (
    slot: keyof ServicePhotos,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      const compressed = await compressImageFile(file);
      setPhotos((prev) => ({ ...prev, [slot]: compressed }));
    } catch {
      setPhotoError('Não foi possível processar a fotografia selecionada.');
    }
  };

  const handleAddPart = () => {
    setParts((prev) => [
      ...prev,
      {
        id: `part-${Date.now()}-${prev.length}`,
        description: '',
        manufacturerRef: '',
        quantity: 1,
      },
    ]);
  };

  const handleUpdatePart = (
    id: string,
    field: keyof ServicePart,
    value: string | number
  ) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };

  const handleRemovePart = (id: string) => {
    setParts((prev) => prev.filter((p) => p.id !== id));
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

  const buildUpdatedOrder = (isFinalizing: boolean): WorkOrder => {
    const finalDeparture = isFinalizing
      ? departureTime || getCurrentTimeHHMM()
      : departureTime;
    const calculatedDuration = calculateDurationHHMM(arrivalTime, finalDeparture);
    const finalDuration = calculatedDuration || actionDurationHours.trim();

    const cleanParts = parts
      .filter((p) => p.description.trim() !== '' || p.manufacturerRef.trim() !== '')
      .map((p) => ({
        ...p,
        description: p.description.trim() || p.manufacturerRef.trim(),
        manufacturerRef: p.manufacturerRef.trim(),
      }));
    const cleanEquipments = reportedEquipments.filter(
      (eq) => eq.model.trim() !== '' || eq.serialNumber.trim() !== ''
    );

    const report: ServiceReport = {
      actionDate,
      siteName: siteName.trim(),
      clientPresentAtSite,
      workCategory,
      startedAt: initialReport.startedAt ?? new Date().toISOString(),
      arrivalTime,
      departureTime: finalDeparture,
      actionDurationHours: finalDuration,
      distanceKm: Number.isFinite(distanceKm) ? distanceKm : 0,
      warrantyValidation,
      warrantyJustification: warrantyJustification.trim(),
      confirmedSerialNumber: confirmedSerialNumber.trim(),
      confirmedErrorCode: confirmedErrorCode.trim(),
      reportedEquipments: cleanEquipments,
      sparesIndoor: [
        ...sparesIndoor,
        ...(otherIndoorOpen && customIndoorSpare.trim() ? [customIndoorSpare.trim()] : []),
      ],
      sparesOutdoor: [
        ...sparesOutdoor,
        ...(otherOutdoorOpen && customOutdoorSpare.trim() ? [customOutdoorSpare.trim()] : []),
      ],
      checklist: initialReport.checklist,
      fluorinatedGas: fluorinatedGas.applicable
        ? fluorinatedGas
        : {
            ...fluorinatedGas,
            gasType: 'Sem Intervenção',
            chargedKg: '',
            recoveredKg: '',
          },
      photos,
      parts: cleanParts,
      outcome,
      observations: observations.trim(),
      technicalNotes: technicalNotes.trim(),
      clientSignatureDataUrl,
      clientSignerName: clientSignerName.trim(),
      technicianSignatureDataUrl,
      completedAt: isFinalizing ? new Date().toISOString() : initialReport.completedAt,
    };

    const nextStatus = isFinalizing
      ? outcome === 'Pendente - Aguarda Peça'
        ? 'Aguarda Peça'
        : 'Concluído'
      : order.status === 'Agendado' || order.status === 'Novo'
        ? 'Em Diagnóstico'
        : order.status;

    return {
      ...order,
      status: nextStatus,
      equipment: {
        ...order.equipment,
        serialNumber: confirmedSerialNumber.trim() || order.equipment.serialNumber,
      },
      requestedParts: requestedParts.length > 0 ? requestedParts : undefined,
      report,
    };
  };

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (recoverableDraft) return;
    const timer = window.setTimeout(() => {
      try {
        const snapshot = buildUpdatedOrder(false);
        const savedAt = new Date().toISOString();
        localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            savedAt,
            report: snapshot.report,
            requestedParts: snapshot.requestedParts,
          })
        );
        setAutoDraftSavedAt(
          new Date(savedAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
        );
      } catch {
        // Ignorar limite de quota do browser (fotos grandes continuam em memória até guardar)
      }
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    actionDate,
    siteName,
    clientPresentAtSite,
    workCategory,
    arrivalTime,
    departureTime,
    actionDurationHours,
    distanceKm,
    warrantyValidation,
    warrantyJustification,
    confirmedSerialNumber,
    confirmedErrorCode,
    reportedEquipments,
    sparesIndoor,
    customIndoorSpare,
    otherIndoorOpen,
    sparesOutdoor,
    customOutdoorSpare,
    otherOutdoorOpen,
    fluorinatedGas,
    photos,
    parts,
    requestedParts,
    outcome,
    observations,
    technicalNotes,
    clientSignatureDataUrl,
    clientSignerName,
    technicianSignatureDataUrl,
  ]);

  const handleSaveDraftClick = () => {
    setValidationError('');
    clearLocalDraft();
    onSaveDraft(buildUpdatedOrder(false));
  };

  const handleFinalizeClick = (e: React.FormEvent) => {
    e.preventDefault();
    if (warrantyValidation === 'Não Elegível' && !warrantyJustification.trim()) {
      setValidationError(
        'Indique a justificação para a não elegibilidade da garantia no local.'
      );
      return;
    }
    if (!technicalNotes.trim()) {
      setValidationError('Preencha o relatório técnico da intervenção antes de finalizar.');
      return;
    }
    if (!clientSignerName.trim()) {
      setValidationError('Indique o nome legível de quem assina a folha de serviço.');
      return;
    }
    setValidationError('');
    clearLocalDraft();
    onFinalize(buildUpdatedOrder(true));
  };

  const photoSlots: Array<{ key: keyof ServicePhotos; title: string; hint: string }> = [
    {
      key: 'nameplate',
      title: 'Chapa de Características',
      hint: 'Etiqueta com modelo e nº de série',
    },
    {
      key: 'invoice',
      title: 'Fatura / Comprovativo de Compra',
      hint: 'Documento para validação da garantia',
    },
    {
      key: 'fault',
      title: 'Avaria / Instalação',
      hint: 'Local da avaria ou erro apresentado',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-4 sm:py-6 pb-24 space-y-5">
      {/* Barra superior compacta */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar à Lista
        </button>

        <div className="text-right">
          <p className="text-xs font-mono text-slate-500 tabular-nums">{order.processRef}</p>
          <p className="text-sm font-bold font-mono text-slate-900 tabular-nums">
            {order.orderNumber}
          </p>
          {autoDraftSavedAt && (
            <p className="text-[11px] text-emerald-700 font-medium">
              Rascunho local guardado às {autoDraftSavedAt}
            </p>
          )}
        </div>
      </div>

      {/* Recuperação de rascunho automático */}
      {recoverableDraft && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-950">
            <p className="font-bold">Rascunho não enviado encontrado neste dispositivo</p>
            <p className="mt-0.5 text-amber-900">
              Guardado automaticamente às{' '}
              {new Date(recoverableDraft.savedAt).toLocaleTimeString('pt-PT', {
                hour: '2-digit',
                minute: '2-digit',
              })}{' '}
              ({formatDatePt(recoverableDraft.savedAt)}). Pretende recuperar os dados preenchidos?
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={clearLocalDraft}
              className="min-h-[38px] rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={applyRecoverableDraft}
              className="min-h-[38px] rounded-lg bg-[#164E87] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
            >
              Recuperar
            </button>
          </div>
        </div>
      )}

      {/* Histórico Anterior do Equipamento / Cliente */}
      {equipmentHistory.length > 0 && (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#164E87]">
              <History className="h-4 w-4 text-[#164E87] shrink-0" />
              Histórico do Equipamento / Cliente ({equipmentHistory.length}{' '}
              {equipmentHistory.length === 1 ? 'registo anterior' : 'registos anteriores'})
            </div>
            {showHistory ? (
              <ChevronUp className="h-4 w-4 text-[#164E87] shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#164E87] shrink-0" />
            )}
          </button>

          {showHistory && (
            <div className="mt-3 space-y-2.5">
              {equipmentHistory.map(({ order: prevOrder, matchReason }) => (
                <div
                  key={prevOrder.id}
                  className="rounded-xl border border-blue-100 bg-white p-3 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#164E87]">
                      {prevOrder.orderNumber} · {formatDatePt(prevOrder.scheduledDate)}
                    </span>
                    <span className="text-[11px] font-semibold text-[#164E87]">
                      {matchReason === 'serial' ? 'Mesmo Nº Série' : 'Mesmo Cliente'} ·{' '}
                      {prevOrder.status}
                    </span>
                  </div>
                  <p className="text-slate-700 font-medium">
                    {prevOrder.equipment.brand} {prevOrder.equipment.type} · Erro:{' '}
                    <span className="font-mono">
                      {prevOrder.report?.confirmedErrorCode || prevOrder.reportedErrorCode || '—'}
                    </span>
                  </p>
                  {prevOrder.report?.technicalNotes && (
                    <p className="text-slate-600 leading-relaxed">
                      {prevOrder.report.technicalNotes}
                    </p>
                  )}
                  {prevOrder.report?.parts && prevOrder.report.parts.length > 0 && (
                    <p className="text-slate-500">
                      Peças:{' '}
                      {prevOrder.report.parts
                        .map((p) => `${p.quantity}x ${p.description}`)
                        .join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Resumo da Obra + Dados da Ação Save21 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-slate-900">{order.customer.name}</h1>
            <p className="text-xs text-slate-600 mt-0.5">
              {order.equipment.brand} · {order.equipment.type} ·{' '}
              <span className="font-mono">
                {order.equipment.outdoorModel || order.equipment.indoorModel}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <StatusLabel status={order.status} />
            <ServiceTypeLabel serviceType={order.serviceType} />
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
          <span className="font-semibold text-slate-900">Avaria reportada:</span>{' '}
          {order.reportedFault}
        </div>

        {/* Campos reais da folha Save21: Data da Acção, Nome da Obra, Tipo de Serviço, Presença */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Data da Acção
            </label>
            <input
              type="date"
              value={actionDate}
              onChange={(e) => setActionDate(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nome da Obra / Local
            </label>
            <input
              type="text"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="Nome da obra ou instalação"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tipo de Serviço (Folha Save21)
            </label>
            <select
              value={workCategory}
              onChange={(e) => setWorkCategory(e.target.value as Save21WorkCategory)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {SAVE21_WORK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <p className="block text-xs font-medium text-slate-700 mb-1">
              Cliente presente na ação
            </p>
            <div className="grid grid-cols-3 gap-2">
              {CLIENT_PRESENCE_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setClientPresentAtSite(opt)}
                  className={`min-h-[44px] rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    clientPresentAtSite === opt
                      ? 'border-[#164E87] bg-[#164E87] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tempos e Distância */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Hora de Chegada
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="time"
                value={arrivalTime}
                onChange={(e) => handleArrivalChange(e.target.value)}
                className="flex-1 min-h-[44px] rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums"
              />
              <button
                type="button"
                onClick={() => handleArrivalChange(getCurrentTimeHHMM())}
                aria-label="Registar hora atual de chegada"
                className="min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Hora de Saída
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="time"
                value={departureTime}
                onChange={(e) => handleDepartureChange(e.target.value)}
                className="flex-1 min-h-[44px] rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums"
              />
              <button
                type="button"
                onClick={() => handleDepartureChange(getCurrentTimeHHMM())}
                aria-label="Registar hora atual de saída"
                className="min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tempo da Acção (h.min)
            </label>
            <input
              type="text"
              value={actionDurationHours}
              onChange={(e) => setActionDurationHours(e.target.value)}
              placeholder="0.00"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono font-semibold text-slate-900 tabular-nums focus:bg-white"
            />
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              {formatDurationLabel(arrivalTime, departureTime)}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Distância da Ação (Km)
            </label>
            <input
              type="number"
              min={0}
              value={distanceKm}
              onChange={(e) => setDistanceKm(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>
        </div>
      </section>

      <form onSubmit={handleFinalizeClick} className="space-y-5">
        {/* 1. Validação de Garantia & Equipamentos (até 5 unidades) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-[#164E87] uppercase tracking-wider">
            1. Validação de Garantia e Equipamentos
          </h2>

          <div>
            <p className="text-xs font-medium text-slate-700 mb-2">
              Elegibilidade da Garantia no Local
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setWarrantyValidation('Elegível')}
                className={`min-h-[46px] rounded-xl border px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  warrantyValidation === 'Elegível'
                    ? 'border-[#164E87] bg-blue-50 text-[#164E87]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Elegível
              </button>
              <button
                type="button"
                onClick={() => setWarrantyValidation('Não Elegível')}
                className={`min-h-[46px] rounded-xl border px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  warrantyValidation === 'Não Elegível'
                    ? 'border-red-600 bg-red-50 text-red-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Não Elegível
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Justificação / Observações de Garantia{' '}
              {warrantyValidation === 'Não Elegível' && <span className="text-red-600">*</span>}
            </label>
            <textarea
              rows={2}
              value={warrantyJustification}
              onChange={(e) => setWarrantyJustification(e.target.value)}
              placeholder="Ex: Instalação conforme manual do fabricante, ou Não Elegível por erro de instalação / falta de manutenção..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Confirmação do Nº de Série Principal
              </label>
              <input
                type="text"
                value={confirmedSerialNumber}
                onChange={(e) => setConfirmedSerialNumber(e.target.value)}
                placeholder="Confirmar chapa de características"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Código de Erro Apresentado
              </label>
              <input
                type="text"
                value={confirmedErrorCode}
                onChange={(e) => setConfirmedErrorCode(e.target.value)}
                placeholder="Ex: E14, AL-09, Sem erro"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>
          </div>

          {/* Lista de Equipamentos Intervencionados (até 5 como na folha Save21) */}
          <div className="pt-2 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800">
                Equipamentos Intervencionados (Modelo + Nº de Série)
              </p>
              {reportedEquipments.length < 5 && (
                <button
                  type="button"
                  onClick={handleAddEquipmentLine}
                  className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Equipamento
                </button>
              )}
            </div>

            <div className="space-y-2">
              {reportedEquipments.map((eq, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-center">
                  <input
                    type="text"
                    value={eq.model}
                    onChange={(e) => handleUpdateEquipmentLine(idx, 'model', e.target.value)}
                    placeholder="Modelo (Ex: AS25S2SF1FA)"
                    className="sm:col-span-5 min-h-[42px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                  <input
                    type="text"
                    value={eq.serialNumber}
                    onChange={(e) =>
                      handleUpdateEquipmentLine(idx, 'serialNumber', e.target.value)
                    }
                    placeholder="Nº de série"
                    className="sm:col-span-5 min-h-[42px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                  <div className="sm:col-span-1 flex justify-end">
                    {reportedEquipments.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveEquipmentLine(idx)}
                        aria-label="Remover equipamento"
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. Registo de Gases Fluorados */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#164E87] uppercase tracking-wider">
              2. Registo de Gases Fluorados
            </h2>
            <button
              type="button"
              onClick={() =>
                setFluorinatedGas((prev) => ({
                  ...prev,
                  applicable: !prev.applicable,
                  gasType: !prev.applicable ? 'R32' : 'Sem Intervenção',
                }))
              }
              className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                fluorinatedGas.applicable
                  ? 'border-[#164E87] bg-[#164E87] text-white'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {fluorinatedGas.applicable && <Check className="h-3.5 w-3.5" />}
              {fluorinatedGas.applicable ? 'Com Intervenção em Gás' : 'Registar Fluido'}
            </button>
          </div>

          {fluorinatedGas.applicable ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tipo de Gás
                </label>
                <select
                  value={fluorinatedGas.gasType}
                  onChange={(e) =>
                    setFluorinatedGas((prev) => ({
                      ...prev,
                      gasType: e.target.value as FluorinatedGasType,
                    }))
                  }
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                >
                  {GAS_TYPES.filter((g) => g !== 'Sem Intervenção').map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Qtd. Carregada (kg)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={fluorinatedGas.chargedKg}
                  onChange={(e) =>
                    setFluorinatedGas((prev) => ({ ...prev, chargedKg: e.target.value }))
                  }
                  placeholder="0.00"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Qtd. Recuperada (kg)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={fluorinatedGas.recoveredKg}
                  onChange={(e) =>
                    setFluorinatedGas((prev) => ({ ...prev, recoveredKg: e.target.value }))
                  }
                  placeholder="0.00"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() =>
                    setFluorinatedGas((prev) => ({
                      ...prev,
                      leakTestPassed: !prev.leakTestPassed,
                    }))
                  }
                  className={`w-full min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    fluorinatedGas.leakTestPassed
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-red-300 bg-red-50 text-red-900'
                  }`}
                >
                  Estanqueidade: {fluorinatedGas.leakTestPassed ? 'Aprovada' : 'Com Fuga'}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Sem intervenção no circuito frigorígeno. Prima &ldquo;Registar Fluido&rdquo; caso
              tenha carregado ou recuperado gás fluorado.
            </p>
          )}
        </section>

        {/* 3. Fotos Obrigatórias */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3.5">
          <h2 className="text-sm font-bold text-[#164E87] uppercase tracking-wider">
            3. Fotos Obrigatórias (Garantia)
          </h2>

          {photoError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
              {photoError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {photoSlots.map((slot) => {
              const photoSrc = photos[slot.key];
              return (
                <div
                  key={slot.key}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">{slot.title}</p>
                    <p className="text-[11px] text-slate-500">{slot.hint}</p>
                  </div>

                  {photoSrc ? (
                    <div className="relative">
                      <img
                        src={photoSrc}
                        alt={slot.title}
                        className="w-full h-36 object-cover rounded-lg border border-slate-300 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPhotos((prev) => ({ ...prev, [slot.key]: undefined }))
                        }
                        className="mt-2 w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remover Foto
                      </button>
                    </div>
                  ) : (
                    <label className="min-h-[96px] rounded-lg border-2 border-dashed border-slate-300 bg-white hover:border-[#164E87] transition-colors flex flex-col items-center justify-center gap-1.5 p-3 cursor-pointer text-center">
                      <div className="flex items-center gap-1.5 text-[#164E87]">
                        <Camera className="h-5 w-5" />
                        <Upload className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-semibold text-slate-700">
                        Fotografar ou Anexar
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => handlePhotoUpload(slot.key, e)}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Spares Rápidos + Pedido ou Aplicação de Peças e Desfecho */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#164E87] uppercase tracking-wider">
              4. Spares e Pedido / Aplicação de Peças
            </h2>
            <button
              type="button"
              onClick={handleAddPart}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Adicionar Peça
            </button>
          </div>

          {requestedParts.length > 0 && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#164E87]">
                <Package className="h-4 w-4 shrink-0" />
                Peças Requisitadas / Levadas para esta OT (Dept. Peças)
              </div>
              <div className="space-y-2.5">
                {requestedParts.map((reqPart) => {
                  const isReturn =
                    reqPart.status === 'Para Devolver ao Dept. Peças' ||
                    reqPart.status === 'Devolvida ao Dept. Peças';
                  return (
                    <div
                      key={reqPart.id}
                      className={`rounded-xl border bg-white p-3 space-y-2.5 ${
                        reqPart.status === 'Para Devolver ao Dept. Peças'
                          ? 'border-amber-300'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {reqPart.description}{' '}
                            <span className="font-mono font-normal text-slate-600">
                              × {reqPart.quantity}
                            </span>
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                            {reqPart.requisitionNumber
                              ? `Nº Req.: ${reqPart.requisitionNumber}`
                              : 'Sem nº req.'}
                            {reqPart.manufacturerRef
                              ? ` · Ref. Fab.: ${reqPart.manufacturerRef}`
                              : ''}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${getRequestedPartStatusStyle(
                            reqPart.status
                          )}`}
                        >
                          {reqPart.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateRequestedPart(reqPart.id, {
                              status: 'Entregue ao Técnico',
                            })
                          }
                          className={`min-h-[40px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                            reqPart.status === 'Entregue ao Técnico'
                              ? 'border-[#164E87] bg-blue-50 text-[#164E87]'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          Em Posse / A Levar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateRequestedPart(reqPart.id, {
                              status: 'Aplicada na OT',
                            })
                          }
                          className={`min-h-[40px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                            reqPart.status === 'Aplicada na OT'
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          Aplicada na OT
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateRequestedPart(reqPart.id, {
                              status: 'Para Devolver ao Dept. Peças' as RequestedPartStatus,
                            })
                          }
                          className={`min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                            isReturn
                              ? 'border-amber-500 bg-amber-50 text-amber-950'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-amber-50/50'
                          }`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Devolver (Não Necessária)
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Seleção rápida Spares Unidade Interior e Exterior (Registo sem peças requisitadas) */}
          {(() => {
            const activeReqDescs = requestedParts
              .filter(
                (p) =>
                  p.status !== 'Para Devolver ao Dept. Peças' &&
                  p.status !== 'Devolvida ao Dept. Peças'
              )
              .map((p) => p.description.trim().toLowerCase())
              .filter(Boolean);
            const isCoveredByRequisition = (spare: string) => {
              const s = spare.trim().toLowerCase();
              return activeReqDescs.some((d) => d.includes(s) || s.includes(d));
            };

            if (!showUnrequestedSpares) {
              return (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-700">
                    <PackageCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                    <span>
                      <strong className="font-semibold text-slate-900">
                        Registo sem peças extras:
                      </strong>{' '}
                      serão consideradas apenas as peças requisitadas acima.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowUnrequestedSpares(true)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Registo sem peças requisitadas
                  </button>
                </div>
              );
            }

            return (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#164E87]">
                    <PackageCheck className="h-4 w-4 shrink-0" />
                    <span>Registo sem peças requisitadas (aplicação rápida em obra)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSparesIndoor([]);
                      setSparesOutdoor([]);
                      setCustomIndoorSpare('');
                      setCustomOutdoorSpare('');
                      setOtherIndoorOpen(false);
                      setOtherOutdoorOpen(false);
                      if (requestedParts.length > 0) {
                        setShowUnrequestedSpares(false);
                      }
                    }}
                    className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Check className="h-3 w-3 text-emerald-700" />
                    Sem peças
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-800">
                      Peças Unidade Interior
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {INDOOR_SPARES_OPTIONS.map((spare) => {
                        const active = sparesIndoor.includes(spare);
                        const covered = isCoveredByRequisition(spare);
                        return (
                          <button
                            key={spare}
                            type="button"
                            disabled={covered && !active}
                            title={
                              covered && !active
                                ? 'Já consta nas Peças Requisitadas acima'
                                : undefined
                            }
                            onClick={() => handleToggleIndoorSpare(spare)}
                            className={`min-h-[44px] rounded-lg border px-2.5 py-2 text-xs font-semibold leading-tight text-center transition-colors ${
                              covered && !active
                                ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                                : active
                                  ? 'border-[#164E87] bg-[#164E87] text-white cursor-pointer'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'
                            }`}
                          >
                            {spare}
                            {covered && !active && (
                              <span className="block text-[10px] font-normal">
                                (Já requisitada)
                              </span>
                            )}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          setOtherIndoorOpen((prev) => {
                            if (prev) setCustomIndoorSpare('');
                            return !prev;
                          });
                        }}
                        className={`min-h-[44px] rounded-lg border px-2.5 py-2 text-xs font-semibold leading-tight text-center transition-colors cursor-pointer ${
                          otherIndoorOpen
                            ? 'border-[#164E87] bg-[#164E87] text-white'
                            : 'border-dashed border-slate-400 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Outra (especificar)
                      </button>
                    </div>
                    {otherIndoorOpen && (
                      <input
                        type="text"
                        value={customIndoorSpare}
                        onChange={(e) => setCustomIndoorSpare(e.target.value)}
                        placeholder="Escreva outra peça Un. Interior..."
                        aria-label="Outra peça Unidade Interior"
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                      />
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-800">
                      Peças Unidade Exterior
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {OUTDOOR_SPARES_OPTIONS.map((spare) => {
                        const active = sparesOutdoor.includes(spare);
                        const covered = isCoveredByRequisition(spare);
                        return (
                          <button
                            key={spare}
                            type="button"
                            disabled={covered && !active}
                            title={
                              covered && !active
                                ? 'Já consta nas Peças Requisitadas acima'
                                : undefined
                            }
                            onClick={() => handleToggleOutdoorSpare(spare)}
                            className={`min-h-[44px] rounded-lg border px-2.5 py-2 text-xs font-semibold leading-tight text-center transition-colors ${
                              covered && !active
                                ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                                : active
                                  ? 'border-[#164E87] bg-[#164E87] text-white cursor-pointer'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'
                            }`}
                          >
                            {spare}
                            {covered && !active && (
                              <span className="block text-[10px] font-normal">
                                (Já requisitada)
                              </span>
                            )}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          setOtherOutdoorOpen((prev) => {
                            if (prev) setCustomOutdoorSpare('');
                            return !prev;
                          });
                        }}
                        className={`min-h-[44px] rounded-lg border px-2.5 py-2 text-xs font-semibold leading-tight text-center transition-colors cursor-pointer ${
                          otherOutdoorOpen
                            ? 'border-[#164E87] bg-[#164E87] text-white'
                            : 'border-dashed border-slate-400 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Outra (especificar)
                      </button>
                    </div>
                    {otherOutdoorOpen && (
                      <input
                        type="text"
                        value={customOutdoorSpare}
                        onChange={(e) => setCustomOutdoorSpare(e.target.value)}
                        placeholder="Escreva outra peça Un. Exterior..."
                        aria-label="Outra peça Unidade Exterior"
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {parts.length === 0 ? (
            <p className="text-xs text-slate-500">
              Sem peças específicas listadas com referência. Prima &ldquo;Adicionar Peça&rdquo; para
              indicar referência do fabricante e quantidade.
            </p>
          ) : (
            <div className="space-y-3">
              {parts.map((part) => (
                <div
                  key={part.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Descrição da Peça
                    </label>
                    <input
                      type="text"
                      value={part.description}
                      onChange={(e) => handleUpdatePart(part.id, 'description', e.target.value)}
                      placeholder="Ex: Placa Inverter / Sonda NTC"
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Ref. Fabricante
                    </label>
                    <input
                      type="text"
                      value={part.manufacturerRef}
                      onChange={(e) =>
                        handleUpdatePart(part.id, 'manufacturerRef', e.target.value)
                      }
                      placeholder="Referência"
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Qtd.
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={part.quantity}
                      onChange={(e) =>
                        handleUpdatePart(
                          part.id,
                          'quantity',
                          Math.max(1, parseInt(e.target.value, 10) || 1)
                        )
                      }
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemovePart(part.id)}
                      aria-label="Remover peça"
                      className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2">
            <p className="text-xs font-medium text-slate-700 mb-2">
              Desfecho da Intervenção
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setOutcome('Concluída')}
                className={`min-h-[48px] rounded-xl border px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  outcome === 'Concluída'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Concluída
              </button>
              <button
                type="button"
                onClick={() => setOutcome('Pendente - Aguarda Peça')}
                className={`min-h-[48px] rounded-xl border px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  outcome === 'Pendente - Aguarda Peça'
                    ? 'border-orange-500 bg-orange-50 text-orange-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Pendente - Aguarda Peça
              </button>
            </div>
          </div>
        </section>

        {/* 5. Observações, Relatório Técnico e Assinatura Digital */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-[#164E87] uppercase tracking-wider">
            5. Observações, Relatório e Assinatura
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Observações de Obra
            </label>
            <textarea
              rows={2}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="Notas sobre acessos, condições da instalação ou recomendações ao cliente..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-medium text-slate-700">
                Relatório Técnico Detalhado da Intervenção *
              </label>
              {technicalNotes.trim() && (
                <button
                  type="button"
                  onClick={() => setTechnicalNotes('')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-red-50 hover:border-red-200 hover:text-red-700 cursor-pointer transition-colors"
                >
                  <Trash2 className="h-3 w-3" />
                  Limpar texto
                </button>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#164E87]">
                    Descrições de Intervenções Técnicas
                  </p>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTemplateInsertMode('replace')}
                      className={`rounded-md px-2 py-1 font-semibold transition-colors cursor-pointer ${
                        templateInsertMode === 'replace'
                          ? 'bg-[#164E87] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Substituir texto
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplateInsertMode('append')}
                      className={`rounded-md px-2 py-1 font-semibold transition-colors cursor-pointer ${
                        templateInsertMode === 'append'
                          ? 'bg-[#164E87] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Acrescentar
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {[
                    {
                      label: '1. Substituição da PCB da unidade exterior',
                      text: 'Procedeu-se à substituição da placa eletrónica de controlo (PCB) da unidade exterior. Após a intervenção, foram efectuados testes de funcionamento, tendo-se confirmado que o equipamento se encontra a funcionar dentro dos parâmetros normais.',
                    },
                    {
                      label: '2. Substituição do módulo Inverter',
                      text: 'Efectuada a substituição do módulo Inverter da unidade exterior. Após a intervenção, foram realizados testes de funcionamento, confirmando-se o correcto funcionamento do equipamento, dentro dos parâmetros normais de operação.',
                    },
                    {
                      label: '3. Substituição da PCB da unidade interior',
                      text: 'Procedeu-se à substituição da placa electrónica de controlo (PCB) da unidade interior. Após a substituição, foram efectuados testes operacionais, tendo-se verificado o correcto funcionamento do equipamento.',
                    },
                    {
                      label: '4. Substituição do motor do ventilador da unidade exterior',
                      text: 'Efectuada a substituição do motor do ventilador da unidade exterior. Após a intervenção, foram realizados testes de funcionamento, confirmando-se o correcto funcionamento do ventilador e do equipamento.',
                    },
                    {
                      label: '5. Substituição do motor do ventilador da unidade interior',
                      text: 'Efectuada a substituição do motor do ventilador da unidade interior. Após a intervenção, foram realizados testes de funcionamento, confirmando-se o correcto funcionamento do ventilador e do equipamento.',
                    },
                  ].map((item) => {
                    const isSelected = technicalNotes.includes(item.text);
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() =>
                          setTechnicalNotes((prev) => {
                            if (templateInsertMode === 'replace') return item.text;
                            const trimmed = prev.trim();
                            if (!trimmed) return item.text;
                            if (trimmed.includes(item.text)) return prev;
                            return `${trimmed}\n${item.text}`;
                          })
                        }
                        className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-[#164E87] bg-blue-50 text-[#164E87]'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50 hover:text-[#164E87]'
                        }`}
                      >
                        {templateInsertMode === 'append' ? `+ ${item.label}` : item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Expressões Técnicas de Fecho / Testes (acrescentar no fim)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Após a intervenção, o equipamento ficou operacional, sem apresentar anomalias.',
                    'Efectuados testes de funcionamento, tendo-se confirmado o normal funcionamento do equipamento.',
                    'Restabelecidas as condições normais de funcionamento do equipamento.',
                    'Equipamento testado e a funcionar de acordo com os parâmetros técnicos especificados pelo fabricante.',
                    'Após a reparação, confirmou-se o correcto funcionamento dos componentes intervencionados.',
                    'Concluída a intervenção, o equipamento ficou em pleno funcionamento.',
                    'Realizadas verificações técnicas, não tendo sido detectadas quaisquer anomalias durante os testes.',
                  ].map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() =>
                        setTechnicalNotes((prev) => {
                          const trimmed = prev.trim();
                          if (!trimmed) return phrase;
                          if (trimmed.includes(phrase)) return prev;
                          return `${trimmed}\n${phrase}`;
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-[#164E87] cursor-pointer transition-colors"
                    >
                      + {phrase}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <textarea
              rows={5}
              value={technicalNotes}
              onChange={(e) => setTechnicalNotes(e.target.value)}
              placeholder="Descreva os testes efetuados, causa raiz identificada, reparação executada ou peças solicitadas..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nome Legível do Cliente / Responsável de Obra *
            </label>
            <input
              type="text"
              value={clientSignerName}
              onChange={(e) => setClientSignerName(e.target.value)}
              placeholder="Nome completo de quem assina"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-800">Assinatura Cliente</p>
            <SignaturePad
              value={clientSignatureDataUrl}
              onChange={setClientSignatureDataUrl}
              caption="Assinatura do cliente ou responsável de obra"
            />
          </div>

          {/* Assinatura Téc. Save21 (pré-preenchida do perfil do técnico) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Assinatura Téc. Save21 ({technician?.name || 'Técnico'})
                </p>
                <p className="text-[11px] text-slate-500">
                  {technicianSignatureDataUrl
                    ? 'Pré-preenchida automaticamente a partir do perfil do técnico.'
                    : 'Sem assinatura no perfil. Pode assinar abaixo para esta folha.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTechSignature((prev) => !prev)}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <PenTool className="h-3.5 w-3.5 text-[#164E87]" />
                {editingTechSignature ? 'Fechar Edição' : 'Alterar na Folha'}
              </button>
            </div>

            {editingTechSignature ? (
              <SignaturePad
                key={`report-tech-${order.id}`}
                value={technicianSignatureDataUrl}
                onChange={setTechnicianSignatureDataUrl}
                caption="Assinatura do técnico para esta folha de serviço"
                compact
              />
            ) : (
              <div className="h-20 rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden px-3">
                {technicianSignatureDataUrl ? (
                  <img
                    src={technicianSignatureDataUrl}
                    alt={`Assinatura de ${technician?.name || 'Técnico Save21'}`}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-400">Sem assinatura registada</span>
                )}
              </div>
            )}
          </div>
        </section>

        {validationError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {validationError}
          </div>
        )}

        {/* Botões finais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={handleSaveDraftClick}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Guardar Rascunho
          </button>

          <button
            type="submit"
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#164E87] px-5 py-3 text-sm font-semibold text-white hover:bg-[#123F6D] shadow-xs cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            Finalizar e Gerar Folha A4 (PDF)
          </button>
        </div>
      </form>
    </div>
  );
};
