import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Copy, Download, Edit3, Loader2, Mail, Printer, X } from 'lucide-react';
import { BILLING_CATEGORIES, Technician, WorkOrder } from '../types';
import { inferBillingCategory } from '../utils/billingDefaults';
import {
  DocumentEmailPayload,
  buildBillingSheetEmailData,
  triggerMailto,
} from '../utils/exports';
import {
  computeBillingTotals,
  formatCurrencyEur,
  formatDatePt,
} from '../utils/formatters';
import { exportElementToPdf } from '../utils/pdfExport';
import { Save21Logo } from './Save21Logo';
import { BillingStatusLabel } from './StatusBadge';

interface BillingSheetA4Props {
  order: WorkOrder;
  technician?: Technician;
  onEditBilling: () => void;
  onBack: () => void;
}

export const BillingSheetA4: React.FC<BillingSheetA4Props> = ({
  order,
  technician,
  onEditBilling,
  onBack,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [emailBanner, setEmailBanner] = useState<DocumentEmailPayload | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const billing = order.billing;
  const report = order.report;

  const totals = useMemo(
    () => computeBillingTotals(billing?.lines ?? []),
    [billing?.lines]
  );

  if (!billing) {
    return null;
  }

  const pdfFilename = `Save21-Faturacao-${billing.billingNumber}.pdf`;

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
    const emailData = buildBillingSheetEmailData(order);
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
            Folha de Faturação · <span className="font-mono">{billing.billingNumber}</span>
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
              onClick={onEditBilling}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Edit3 className="h-4 w-4" />
              Editar Faturação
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
                    : 'Sem email na ficha de faturação · '}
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

      {/* Documento A4 de Faturação */}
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
              <p>Departamento Administrativo & Faturação</p>
              <p>Assistência Técnica e Manutenção · Portugal</p>
            </div>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Folha de Faturação de Serviço
            </p>
            <p className="mt-0.5 text-lg font-bold font-mono text-[#164E87] tabular-nums">
              {billing.billingNumber}
            </p>
            <div className="mt-1 sm:flex sm:justify-end">
              <BillingStatusLabel status={billing.status} />
            </div>
            <div className="mt-2 text-xs text-slate-700 space-y-0.5 tabular-nums">
              <p>
                <span className="font-semibold">Data Emissão:</span>{' '}
                {formatDatePt(billing.issueDate)}
              </p>
              <p>
                <span className="font-semibold">Ordem Trabalho:</span>{' '}
                <span className="font-mono">{order.orderNumber}</span>
              </p>
              <p>
                <span className="font-semibold">Ref. Processo:</span>{' '}
                <span className="font-mono">{order.processRef}</span>
              </p>
            </div>
          </div>
        </header>

        {/* Dados de Faturação + Referência Técnica */}
        <section className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 print-break-inside-avoid">
          <div className="rounded-lg border border-slate-300 p-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#164E87] border-b border-slate-200 pb-1.5 mb-2">
              Entidade a Faturar
            </h2>
            <dl className="text-xs space-y-1">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Nome / Firma:</dt>
                <dd className="font-semibold text-right">{billing.billToName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">NIF / NIPC:</dt>
                <dd className="font-mono font-semibold text-right tabular-nums">
                  {billing.billToNif || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Morada:</dt>
                <dd className="text-right">
                  {billing.billToAddress}
                  {billing.billToPostalCode || billing.billToCity
                    ? `, ${billing.billToPostalCode} ${billing.billToCity}`
                    : ''}
                </dd>
              </div>
              {billing.billToEmail && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Email:</dt>
                  <dd className="text-right">{billing.billToEmail}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Ref. Adjudicação / PO:</dt>
                <dd className="font-mono text-right">{billing.purchaseOrderRef || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Condições Pagamento:</dt>
                <dd className="font-semibold text-right">{billing.paymentTerms}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-slate-300 p-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#164E87] border-b border-slate-200 pb-1.5 mb-2">
              Serviço Técnico Associado
            </h2>
            <dl className="text-xs space-y-1">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Tipo Serviço:</dt>
                <dd className="font-semibold text-right">
                  {report?.workCategory || order.serviceType}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Equipamento:</dt>
                <dd className="text-right">
                  {order.equipment.brand} · {order.equipment.type}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Modelo / S/N:</dt>
                <dd className="font-mono text-right">
                  {order.equipment.outdoorModel || order.equipment.indoorModel || '—'} ·{' '}
                  {report?.confirmedSerialNumber || order.equipment.serialNumber || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Técnico Save21:</dt>
                <dd className="font-semibold text-right">{technician?.name || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Data / Tempo Acção:</dt>
                <dd className="font-mono text-right tabular-nums">
                  {formatDatePt(report?.actionDate || order.scheduledDate)} ·{' '}
                  {report?.actionDurationHours ? `${report.actionDurationHours} h.min` : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 shrink-0">Garantia no Local:</dt>
                <dd
                  className={`font-semibold text-right ${
                    report?.warrantyValidation === 'Não Elegível'
                      ? 'text-red-700'
                      : 'text-[#164E87]'
                  }`}
                >
                  {report?.warrantyValidation || '—'}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Tabela de Linhas a Faturar agrupada em 3 secções */}
        <section className="mt-4 print-break-inside-avoid">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#164E87] mb-1.5">
            Discriminação de Serviços e Materiais
          </h2>
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="border border-slate-300 px-2 py-1.5 text-center w-8">#</th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-left">Descrição</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Ref.</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Qtd.</th>
                <th className="border border-slate-300 px-2 py-1.5 text-center">Un.</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">P. Unit.</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Desc.</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">IVA</th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-right">Total Líq.</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {BILLING_CATEGORIES.map((category, catIdx) => {
                const catLines = billing.lines.filter(
                  (line) => inferBillingCategory(line) === category
                );
                const catSubtotal = catLines.reduce((sum, line) => {
                  const net =
                    Math.max(0, line.quantity) *
                    Math.max(0, line.unitPrice) *
                    (1 - Math.min(100, Math.max(0, line.discountPct)) / 100);
                  return sum + net;
                }, 0);

                return (
                  <React.Fragment key={category}>
                    <tr className="bg-slate-50">
                      <td
                        colSpan={8}
                        className="border border-slate-300 px-2.5 py-1.5 font-bold text-[#164E87]"
                      >
                        {catIdx + 1}. {category}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono font-bold text-[#164E87]">
                        {formatCurrencyEur(catSubtotal)}
                      </td>
                    </tr>
                    {catLines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="border border-slate-300 px-2.5 py-1.5 text-[11px] italic text-slate-400"
                        >
                          Sem registos nesta secção.
                        </td>
                      </tr>
                    ) : (
                      catLines.map((line, lineIdx) => {
                        const lineNet =
                          Math.max(0, line.quantity) *
                          Math.max(0, line.unitPrice) *
                          (1 - Math.min(100, Math.max(0, line.discountPct)) / 100);
                        return (
                          <tr key={line.id}>
                            <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-500">
                              {catIdx + 1}.{lineIdx + 1}
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 font-medium text-slate-900">
                              {line.description}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 font-mono text-slate-600">
                              {line.reference || '—'}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                              {line.quantity}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                              {line.unit}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                              {formatCurrencyEur(line.unitPrice)}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                              {line.discountPct > 0 ? `${line.discountPct}%` : '—'}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                              {line.vatRate}%
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono font-semibold">
                              {formatCurrencyEur(lineNet)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* Quadro de IVA + Totais */}
        <section className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-4 print-break-inside-avoid">
          <div className="sm:col-span-7 space-y-3">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#164E87] mb-1">
                Resumo de Impostos (IVA)
              </h2>
              <table className="w-full border-collapse border border-slate-300 text-xs tabular-nums">
                <thead>
                  <tr className="bg-slate-50">
                    <th className="border border-slate-300 px-2.5 py-1 text-left">Taxa IVA</th>
                    <th className="border border-slate-300 px-2.5 py-1 text-right">
                      Base Tributável
                    </th>
                    <th className="border border-slate-300 px-2.5 py-1 text-right">Valor IVA</th>
                  </tr>
                </thead>
                <tbody>
                  {totals.vatBreakdown.map((row) => (
                    <tr key={row.rate}>
                      <td className="border border-slate-300 px-2.5 py-1 font-mono">
                        {row.rate}% {row.rate === 0 ? '(Isento)' : ''}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1 text-right font-mono">
                        {formatCurrencyEur(row.base)}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1 text-right font-mono">
                        {formatCurrencyEur(row.vat)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {billing.notes && (
              <div className="rounded-lg border border-slate-300 p-3 text-xs">
                <p className="font-bold uppercase tracking-wider text-[#164E87] mb-1">
                  Observações de Faturação
                </p>
                <p className="whitespace-pre-line text-slate-700 leading-relaxed">
                  {billing.notes}
                </p>
              </div>
            )}
          </div>

          <div className="sm:col-span-5 rounded-lg border border-slate-300 p-3.5 flex flex-col justify-between bg-slate-50/50">
            <dl className="text-xs space-y-1.5 tabular-nums">
              <div className="flex justify-between text-slate-600">
                <dt>Subtotal Ilíquido:</dt>
                <dd className="font-mono">{formatCurrencyEur(totals.grossSubtotal)}</dd>
              </div>
              {totals.totalDiscount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <dt>Total Descontos:</dt>
                  <dd className="font-mono text-red-700">
                    -{formatCurrencyEur(totals.totalDiscount)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between text-slate-800 font-medium">
                <dt>Base Tributável (s/ IVA):</dt>
                <dd className="font-mono">{formatCurrencyEur(totals.netSubtotal)}</dd>
              </div>
              <div className="flex justify-between text-slate-800 font-medium">
                <dt>Total IVA:</dt>
                <dd className="font-mono">{formatCurrencyEur(totals.totalVat)}</dd>
              </div>
            </dl>

            <div className="mt-3 pt-2.5 border-t-2 border-[#164E87] flex items-center justify-between tabular-nums">
              <span className="text-xs font-bold uppercase tracking-wider text-[#164E87]">
                Total a Faturar
              </span>
              <span className="text-lg font-bold font-mono text-[#164E87]">
                {formatCurrencyEur(totals.grandTotal)}
              </span>
            </div>
          </div>
        </section>

        {/* Validação Interna Save21 */}
        <section className="mt-5 pt-4 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-4 print-break-inside-avoid">
          <div className="rounded-lg border border-slate-300 p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#164E87] mb-1.5">
              Dpt. Manutenção / Técnico Save21
            </p>
            <div className="h-14 border border-slate-200 rounded bg-white flex items-center justify-center overflow-hidden p-1">
              {report?.technicianSignatureDataUrl || technician?.signatureDataUrl ? (
                <img
                  src={report?.technicianSignatureDataUrl || technician?.signatureDataUrl}
                  alt={`Assinatura ${technician?.name || 'Técnico Save21'}`}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-[11px] text-slate-400">Validação técnica</span>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-600">
              Folha Serviço Ref.: <span className="font-mono font-semibold">{order.orderNumber}</span>
              {technician ? ` · ${technician.name}` : ''}
            </p>
          </div>

          <div className="rounded-lg border border-slate-300 p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#164E87] mb-1.5">
              Dpt. Administrativo / Faturação Save21
            </p>
            <div className="h-14 border border-slate-200 rounded bg-white flex items-center justify-center p-2">
              <span className="text-[11px] text-slate-400">Conferência & Emissão de Fatura</span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-600">
              Save21 · Assistência & Manutenção AVAC
            </p>
          </div>
        </section>

        <p className="mt-3 text-[11px] text-slate-500 text-center">
          Documento interno de conferência e pré-faturação — não serve de fatura fiscal (a fatura oficial deve ser emitida em software certificado pela AT) · Save21 Assistência Técnica AVAC.
        </p>
      </div>
    </div>
  );
};
