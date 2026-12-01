import React, { useRef, useState } from 'react';
import { ArrowLeft, Copy, Download, Loader2, Mail, Printer, X } from 'lucide-react';
import { Technician, WorkOrder } from '../types';
import {
  DocumentEmailPayload,
  buildServiceSheetEmailData,
  triggerMailto,
} from '../utils/exports';
import { formatDatePt } from '../utils/formatters';
import { exportElementToPdf } from '../utils/pdfExport';
import { getOrderTechnicians } from '../utils/technicians';
import { Save21Logo } from './Save21Logo';

interface ServiceSheetA4Props {
  order: WorkOrder;
  technician?: Technician;
  technicians?: Technician[];
  onBack: () => void;
}

export const ServiceSheetA4: React.FC<ServiceSheetA4Props> = ({
  order,
  technician,
  technicians,
  onBack,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [emailBanner, setEmailBanner] = useState<DocumentEmailPayload | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const report = order.report;
  const assignedTeam = technicians
    ? getOrderTechnicians(order, technicians)
    : technician
      ? [technician]
      : [];
  const leadTech = assignedTeam[0] ?? technician;
  const supportTechs = assignedTeam.slice(1);
  const pdfFilename = `Save21-Folha-Servico-${order.orderNumber}.pdf`;

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 5000);
  };

  const handleDownloadPdf = async (): Promise<boolean> => {
    if (!sheetRef.current || isExportingPdf) return false;
    setIsExportingPdf(true);
    try {
      await exportElementToPdf(sheetRef.current, pdfFilename);
      showNotice(`PDF «${pdfFilename}» descarregado com sucesso.`);
      return true;
    } catch {
      showNotice('Não foi possível gerar o PDF automaticamente. Tente novamente.');
      return false;
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrint = () => {
    try {
      window.print();
    } catch {
      // ignore if blocked by frame
    }
    showNotice(
      'Se a janela de impressão do sistema não abrir neste separador, clique em «Guardar PDF (A4)» para descarregar e imprimir.'
    );
  };

  const handleSendEmail = async () => {
    const emailData = buildServiceSheetEmailData(order, leadTech, supportTechs);
    await handleDownloadPdf();
    triggerMailto(emailData.mailtoUrl);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(emailData.body).catch(() => undefined);
    }
    setEmailBanner(emailData);
  };

  return (
    <div className="min-h-screen bg-slate-200/70 pb-12">
      {/* Barra superior (oculta na impressão A4) */}
      <div className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-5xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </button>

          <div className="text-sm font-semibold text-slate-800 truncate hidden sm:block">
            Relatório de Trabalhos · <span className="font-mono">{order.orderNumber}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => void handleSendEmail()}
              disabled={isExportingPdf}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Mail className="h-4 w-4" />
              Enviar Email
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={isExportingPdf}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#164E87] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123F6D] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {isExportingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {isExportingPdf ? 'A gerar PDF...' : 'Guardar PDF (A4)'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
              Imprimir
            </button>
          </div>
        </div>
      </div>

      {statusNotice && (
        <div className="no-print mx-auto mt-3 max-w-[210mm] px-4 sm:px-0">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-950 flex items-center justify-between gap-3">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              aria-label="Fechar aviso"
              className="text-emerald-800 hover:text-emerald-950 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {emailBanner && (
        <div className="no-print mx-auto mt-3 max-w-[210mm] px-4 sm:px-0">
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 space-y-2.5 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="text-xs text-slate-900 space-y-0.5">
                <p className="font-bold text-[#164E87]">
                  PDF «{emailBanner.pdfFilename}» descarregado e email preparado
                </p>
                <p className="text-slate-600">
                  {emailBanner.to
                    ? `Destinatário: ${emailBanner.to} · `
                    : 'Sem email na ficha do cliente · '}
                  Anexe o ficheiro PDF descarregado no seu email. Se o Outlook não abriu automaticamente:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmailBanner(null)}
                aria-label="Fechar painel de email"
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={emailBanner.mailtoUrl}
                target="_top"
                rel="noopener noreferrer"
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D]"
              >
                <Mail className="h-3.5 w-3.5" />
                Abrir Outlook (App)
              </a>
              <a
                href={emailBanner.outlookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#164E87] hover:bg-blue-50"
              >
                Abrir Outlook Web
              </a>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(emailBanner.body)
                    .then(() => showNotice('Texto do email copiado para a área de transferência.'))
                    .catch(() => undefined);
                }}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5 text-[#164E87]" />
                Copiar Texto
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#164E87]" />
                Descarregar PDF novamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Documento A4 */}
      <div
        ref={sheetRef}
        className="mx-auto mt-6 max-w-[210mm] bg-white border border-slate-300 shadow-sm p-6 sm:p-10 print-only-container text-slate-900"
      >
        {/* Cabeçalho Corporativo Save21 */}
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-[#164E87]">
          <div>
            <Save21Logo variant="dark" size="md" />
            <div className="mt-2 text-xs text-slate-600 space-y-0.5">
              <p className="font-semibold text-slate-800">
                Save21 - Assistência Técnica AVAC, Lda.
              </p>
              <p>Serviço Especializado de Garantias e Pós-Venda AVAC</p>
              <p>Assistência Técnica e Manutenção · Portugal</p>
            </div>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Folha de Serviço / Relatório de Trabalhos
            </p>
            <p className="mt-0.5 text-lg font-bold font-mono text-[#164E87] tabular-nums">
              {order.orderNumber}
            </p>
            <div className="mt-1.5 text-xs text-slate-700 space-y-0.5 tabular-nums">
              <p>
                <span className="font-semibold">Ref. Processo:</span>{' '}
                <span className="font-mono">{order.processRef}</span>
              </p>
              <p>
                <span className="font-semibold">Data da Acção:</span>{' '}
                {order.scheduledDate
                  ? `${formatDatePt(report?.actionDate || order.scheduledDate)} (${order.scheduledPeriod})`
                  : report?.actionDate
                    ? formatDatePt(report.actionDate)
                    : 'Por agendar'}
              </p>
              <p>
                <span className="font-semibold">Chegada / Saída:</span>{' '}
                <span className="font-mono">
                  {report?.arrivalTime || '—'} / {report?.departureTime || '—'}
                </span>
                {report?.actionDurationHours && (
                  <span className="ml-1.5 font-mono text-slate-600">
                    ({report.actionDurationHours}h)
                  </span>
                )}
              </p>
              {typeof report?.distanceKm === 'number' && (
                <p>
                  <span className="font-semibold">Distância:</span>{' '}
                  <span className="font-mono">{report.distanceKm} km</span>
                </p>
              )}
              {order.createdBy && (
                <p>
                  <span className="font-semibold">Criada por:</span> {order.createdBy}
                </p>
              )}
            </div>
          </div>
        </header>

        {/* Dados do Cliente e Equipamento */}
        <section className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 print-break-inside-avoid">
          <div className="rounded-lg border border-slate-300 p-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#164E87] border-b border-slate-200 pb-1.5 mb-2">
              Cliente Final / Obra
            </h2>
            <dl className="text-xs space-y-1">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Cliente:</dt>
                <dd className="font-semibold text-right">{order.customer.name}</dd>
              </div>
              {report?.siteName && report.siteName !== order.customer.name && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Obra:</dt>
                  <dd className="font-medium text-right">{report.siteName}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Morada:</dt>
                <dd className="text-right">
                  {order.customer.address}, {order.customer.postalCode} {order.customer.city}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Contacto Obra:</dt>
                <dd className="text-right">{order.customer.siteContact || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Cliente presente:</dt>
                <dd className="font-semibold text-right">
                  {report?.clientPresentAtSite || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Telemóvel:</dt>
                <dd className="font-mono text-right tabular-nums">{order.customer.phone}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-slate-300 p-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#164E87] border-b border-slate-200 pb-1.5 mb-2">
              Equipamento e Serviço
            </h2>
            <dl className="text-xs space-y-1">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Marca / Tipo:</dt>
                <dd className="font-semibold text-right">
                  {order.equipment.brand} · {order.equipment.type}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Mod. Interior / Princ.:</dt>
                <dd className="font-mono text-right">{order.equipment.indoorModel || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Mod. Exterior:</dt>
                <dd className="font-mono text-right">{order.equipment.outdoorModel || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Nº Série (Confirmado):</dt>
                <dd className="font-mono font-semibold text-right">
                  {report?.confirmedSerialNumber || order.equipment.serialNumber || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Compra / Instalação:</dt>
                <dd className="font-mono text-right tabular-nums">
                  {formatDatePt(order.equipment.purchaseDate)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Tipo Serviço:</dt>
                <dd className="font-semibold text-right">
                  {report?.workCategory || order.serviceType}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Equipamentos Adicionais / Lista Completa (quando há mais do que 1 ou registados) */}
        {report?.reportedEquipments && report.reportedEquipments.length > 0 && (
          <section className="mt-3 print-break-inside-avoid">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#164E87] mb-1">
              Unidades / Equipamentos Verificados
            </h2>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="border border-slate-300 px-2.5 py-1 font-semibold">#</th>
                  <th className="border border-slate-300 px-2.5 py-1 font-semibold">Modelo</th>
                  <th className="border border-slate-300 px-2.5 py-1 font-semibold">Nº de Série</th>
                </tr>
              </thead>
              <tbody>
                {report.reportedEquipments.map((eq, index) => (
                  <tr key={index}>
                    <td className="border border-slate-300 px-2.5 py-1 font-mono w-10 text-center">
                      {index + 1}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1 font-mono">
                      {eq.model || '—'}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1 font-mono">
                      {eq.serialNumber || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Avaria Reportada e Validação de Garantia */}
        <section className="mt-3.5 rounded-lg border border-slate-300 p-3.5 print-break-inside-avoid">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-bold uppercase tracking-wider text-[#164E87] mb-1">
                Avaria Reportada & Código de Erro
              </p>
              <p className="text-slate-800">{order.reportedFault}</p>
              <p className="mt-1">
                <span className="text-slate-500">Código Erro Reportado / Confirmado:</span>{' '}
                <span className="font-mono font-semibold">
                  {order.reportedErrorCode || '—'} / {report?.confirmedErrorCode || '—'}
                </span>
              </p>
            </div>
            <div>
              <p className="font-bold uppercase tracking-wider text-[#164E87] mb-1">
                Validação de Garantia no Local
              </p>
              <p className="font-semibold">
                Estado:{' '}
                <span
                  className={
                    report?.warrantyValidation === 'Não Elegível'
                      ? 'text-red-700'
                      : 'text-[#164E87]'
                  }
                >
                  {report?.warrantyValidation || 'Por validar'}
                </span>
              </p>
              <p className="mt-1 text-slate-700">
                {report?.warrantyJustification || 'Sem observações adicionais de elegibilidade.'}
              </p>
            </div>
          </div>
        </section>

        {/* Gases Fluorados & Spares / Peças */}
        {report && (
          <section className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-4 print-break-inside-avoid">
            <div className="rounded-lg border border-slate-300 p-3.5 text-xs">
              <h2 className="font-bold uppercase tracking-wider text-[#164E87] border-b border-slate-200 pb-1.5 mb-2">
                Registo de Gases Fluorados
              </h2>
              {report.fluorinatedGas.applicable ? (
                <dl className="space-y-1 tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Fluido Frigorígeno:</dt>
                    <dd className="font-mono font-semibold">{report.fluorinatedGas.gasType}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Quantidade Carregada:</dt>
                    <dd className="font-mono">{report.fluorinatedGas.chargedKg || '0.00'} kg</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Quantidade Recuperada:</dt>
                    <dd className="font-mono">{report.fluorinatedGas.recoveredKg || '0.00'} kg</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Teste de Estanqueidade:</dt>
                    <dd className="font-semibold">
                      {report.fluorinatedGas.leakTestPassed ? 'Aprovado' : 'Não Conforme'}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-slate-600">Sem intervenção no circuito frigorígeno.</p>
              )}
            </div>

            <div className="rounded-lg border border-slate-300 p-3.5 text-xs space-y-2">
              <h2 className="font-bold uppercase tracking-wider text-[#164E87] border-b border-slate-200 pb-1.5">
                Spares, Peças & Desfecho
              </h2>
              <p>
                <span className="text-slate-500">Desfecho:</span>{' '}
                <span className="font-semibold">{report.outcome}</span>
              </p>

              {(report.sparesIndoor?.length || report.sparesOutdoor?.length) ? (
                <div className="text-xs space-y-0.5">
                  {report.sparesIndoor && report.sparesIndoor.length > 0 && (
                    <p>
                      <span className="text-slate-500">Peças Un. Interior:</span>{' '}
                      <span className="font-semibold">{report.sparesIndoor.join(', ')}</span>
                    </p>
                  )}
                  {report.sparesOutdoor && report.sparesOutdoor.length > 0 && (
                    <p>
                      <span className="text-slate-500">Peças Un. Exterior:</span>{' '}
                      <span className="font-semibold">{report.sparesOutdoor.join(', ')}</span>
                    </p>
                  )}
                </div>
              ) : null}

              {report.parts.length > 0 && (
                <table className="w-full border-collapse border border-slate-200 text-xs">
                  <thead>
                    <tr className="bg-slate-50">
                      <th className="border border-slate-200 px-2 py-1 text-left">Descrição</th>
                      <th className="border border-slate-200 px-2 py-1 text-left">Ref. Fab.</th>
                      <th className="border border-slate-200 px-2 py-1 text-right">Qtd</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.parts.map((part) => (
                      <tr key={part.id}>
                        <td className="border border-slate-200 px-2 py-1">{part.description}</td>
                        <td className="border border-slate-200 px-2 py-1 font-mono">
                          {part.manufacturerRef || '—'}
                        </td>
                        <td className="border border-slate-200 px-2 py-1 text-right tabular-nums">
                          {part.quantity}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {(order.requestedParts?.length ?? 0) > 0 && (
                <table className="w-full border-collapse border border-slate-200 text-xs">
                  <thead>
                    <tr className="bg-slate-50">
                      <th className="border border-slate-200 px-2 py-1 text-left">Req. / Peça Dept. Peças</th>
                      <th className="border border-slate-200 px-2 py-1 text-left">Estado</th>
                      <th className="border border-slate-200 px-2 py-1 text-right">Qtd</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.requestedParts!.map((reqPart) => (
                      <tr key={reqPart.id}>
                        <td className="border border-slate-200 px-2 py-1">
                          {reqPart.description}
                          {reqPart.requisitionNumber ? ` (${reqPart.requisitionNumber})` : ''}
                        </td>
                        <td className="border border-slate-200 px-2 py-1">{reqPart.status}</td>
                        <td className="border border-slate-200 px-2 py-1 text-right tabular-nums">
                          {reqPart.quantity}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {report.parts.length === 0 &&
                !(order.requestedParts?.length ?? 0) &&
                !report.sparesIndoor?.length &&
                !report.sparesOutdoor?.length && (
                  <p className="text-slate-600">Sem aplicação ou pedido de peças.</p>
                )}
            </div>
          </section>
        )}

        {/* Observações e Relatório Técnico Detalhado */}
        <section className="mt-3.5 rounded-lg border border-slate-300 p-3.5 text-xs space-y-2 print-break-inside-avoid">
          {report?.observations && (
            <div>
              <h2 className="font-bold uppercase tracking-wider text-[#164E87] mb-0.5">
                Observações
              </h2>
              <p className="whitespace-pre-line text-slate-700 leading-relaxed">
                {report.observations}
              </p>
            </div>
          )}
          <div>
            <h2 className="font-bold uppercase tracking-wider text-[#164E87] mb-0.5">
              Relatório Técnico da Intervenção
            </h2>
            <p className="whitespace-pre-line text-slate-800 leading-relaxed">
              {report?.technicalNotes || 'Sem notas técnicas registadas.'}
            </p>
          </div>
        </section>

        {/* Fotografias Anexadas */}
        {report &&
          (report.photos.nameplate || report.photos.invoice || report.photos.fault) && (
            <section className="mt-3.5 print-break-inside-avoid">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#164E87] mb-2">
                Registo Fotográfico Obrigatório
              </h2>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Chapa de Características', src: report.photos.nameplate },
                  { label: 'Fatura / Comprovativo', src: report.photos.invoice },
                  { label: 'Avaria / Instalação', src: report.photos.fault },
                ].map((photo) => (
                  <div
                    key={photo.label}
                    className="rounded-lg border border-slate-300 p-2 text-center"
                  >
                    <p className="text-[11px] font-semibold text-slate-700 mb-1.5">
                      {photo.label}
                    </p>
                    {photo.src ? (
                      <img
                        src={photo.src}
                        alt={photo.label}
                        className="w-full h-28 object-cover rounded border border-slate-200"
                      />
                    ) : (
                      <div className="w-full h-28 rounded bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-[11px] text-slate-400">
                        Não anexada
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

        {/* Assinaturas: Téc. Save21, Cliente e Dpt. Manutenção Save21 */}
        <section className="mt-5 pt-4 border-t border-slate-300 print-break-inside-avoid">
          <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-4">
            {/* 1. Assinatura Téc. Save21 */}
            <div className="rounded-lg border border-slate-300 p-3 flex flex-col justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#164E87] mb-2">
                Assinatura Téc. Save21
              </p>
              <div className="h-20 border border-slate-200 rounded bg-white flex items-center justify-center overflow-hidden p-1">
                {report?.technicianSignatureDataUrl || leadTech?.signatureDataUrl ? (
                  <img
                    src={report?.technicianSignatureDataUrl || leadTech?.signatureDataUrl}
                    alt={`Assinatura do técnico ${leadTech?.name || 'Save21'}`}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">Sem assinatura</span>
                )}
              </div>
              <div className="mt-2 text-[11px] text-slate-700 space-y-0.5">
                <p className="font-semibold text-slate-900 truncate">
                  {leadTech?.name || 'Por atribuir'}
                </p>
                <p className="text-slate-500 font-mono">
                  Cert. G.F.: {leadTech?.certNumber || '—'}
                </p>
                {supportTechs.length > 0 && (
                  <p className="text-slate-700 pt-0.5">
                    <span className="font-semibold">Apoio em Obra:</span>{' '}
                    {supportTechs.map((t) => t.name).join(', ')}
                  </p>
                )}
              </div>
            </div>

            {/* 2. Assinatura Cliente */}
            <div className="rounded-lg border border-slate-300 p-3 flex flex-col justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#164E87] mb-2">
                Assinatura Cliente
              </p>
              <div className="h-20 border border-slate-200 rounded bg-white flex items-center justify-center overflow-hidden p-1">
                {report?.clientSignatureDataUrl ? (
                  <img
                    src={report.clientSignatureDataUrl}
                    alt="Assinatura do cliente"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">Sem assinatura digital</span>
                )}
              </div>
              <div className="mt-2 text-[11px] text-slate-700 space-y-0.5">
                <p className="text-slate-500">Nome legível:</p>
                <p className="font-semibold text-slate-900 truncate">
                  {report?.clientSignerName || '—'}
                </p>
              </div>
            </div>

            {/* 3. Dpt. Manutenção Save21 */}
            <div className="rounded-lg border border-slate-300 p-3 flex flex-col justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#164E87] mb-2">
                Dpt. Manutenção Save21
              </p>
              <div className="h-20 border border-slate-200 rounded bg-white flex items-center justify-center p-1.5" />
              <div className="mt-2 text-[11px] text-slate-700 space-y-0.5">
                <p className="font-semibold text-slate-900">Save21 · Assistência & Manutenção</p>
                <p className="text-slate-500">Direção Técnica AVAC</p>
              </div>
            </div>
          </div>

          <p className="mt-3 text-[11px] text-slate-500 text-center">
            Documento emitido eletronicamente pela plataforma Save21 · Assistência Técnica AVAC.
            {order.createdBy && <span className="ml-1">· Criada por: {order.createdBy}</span>}
            {order.lastModifiedBy && order.lastModifiedBy !== order.createdBy && (
              <span className="ml-1">· Última edição: {order.lastModifiedBy}</span>
            )}
          </p>
        </section>
      </div>
    </div>
  );
};
