import React, { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, Download, FileSpreadsheet, Flame, Package, Wrench } from 'lucide-react';
import { Technician, WorkOrder } from '../types';
import {
  FgasReportEntry,
  TechnicianMonthlyStatRow,
  downloadFgasCsv,
  downloadTechnicianReportCsv,
} from '../utils/exports';
import { formatDatePt } from '../utils/formatters';
import { getOrderTechnicians, isTechnicianAssignedToOrder } from '../utils/technicians';

interface ReportsAndFgasTabProps {
  orders: WorkOrder[];
  technicians: Technician[];
  onEditOrder: (order: WorkOrder) => void;
}

type PeriodPreset = 'this_month' | 'prev_month' | 'last_90' | 'this_year' | 'all' | 'custom';

function parseDecimalNumber(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.trim().replace(',', '.').replace(/[^\d.-]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function parseHoursValue(raw?: string): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  const colonMatch = trimmed.match(/^(\d+)[:hH](\d{1,2})$/);
  if (colonMatch) {
    return parseInt(colonMatch[1], 10) + parseInt(colonMatch[2], 10) / 60;
  }
  return parseDecimalNumber(trimmed);
}

function getOrderEffectiveDate(order: WorkOrder): string {
  return order.report?.actionDate || order.scheduledDate || order.createdAt.slice(0, 10);
}

function getMonthBounds(offsetMonths: number): { start: string; end: string; label: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  return {
    start: toIso(start),
    end: toIso(end),
    label: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
  };
}

export const ReportsAndFgasTab: React.FC<ReportsAndFgasTabProps> = ({
  orders,
  technicians,
  onEditOrder,
}) => {
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('this_month');
  const [customStart, setCustomStart] = useState<string>(() => getMonthBounds(0).start);
  const [customEnd, setCustomEnd] = useState<string>(() => getMonthBounds(0).end);
  const [selectedTechId, setSelectedTechId] = useState<string>('ALL');

  const dateBounds = useMemo(() => {
    const today = new Date();
    const toIso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    if (periodPreset === 'this_month') {
      return getMonthBounds(0);
    }
    if (periodPreset === 'prev_month') {
      return getMonthBounds(-1);
    }
    if (periodPreset === 'last_90') {
      const start = new Date(today);
      start.setDate(today.getDate() - 90);
      return { start: toIso(start), end: toIso(today), label: 'ultimos-90-dias' };
    }
    if (periodPreset === 'this_year') {
      return {
        start: `${today.getFullYear()}-01-01`,
        end: `${today.getFullYear()}-12-31`,
        label: String(today.getFullYear()),
      };
    }
    if (periodPreset === 'custom') {
      return {
        start: customStart || '1970-01-01',
        end: customEnd || '2999-12-31',
        label: `${customStart || 'inicio'}_${customEnd || 'fim'}`,
      };
    }
    return { start: '', end: '', label: 'completo' };
  }, [periodPreset, customStart, customEnd]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (selectedTechId !== 'ALL' && !isTechnicianAssignedToOrder(order, selectedTechId)) {
        return false;
      }
      if (dateBounds.start || dateBounds.end) {
        const eff = getOrderEffectiveDate(order);
        if (dateBounds.start && eff < dateBounds.start) return false;
        if (dateBounds.end && eff > dateBounds.end) return false;
      }
      return true;
    });
  }, [orders, selectedTechId, dateBounds]);

  const techStatsRows: TechnicianMonthlyStatRow[] = useMemo(() => {
    const list =
      selectedTechId === 'ALL'
        ? technicians
        : technicians.filter((t) => t.id === selectedTechId);

    return list.map((tech) => {
      const techOrders = filteredOrders.filter((o) => isTechnicianAssignedToOrder(o, tech.id));
      let completedOrders = 0;
      let pendingOrders = 0;
      let warrantyOrders = 0;
      let outOfWarrantyOrders = 0;
      let commissioningOrders = 0;
      let totalHours = 0;
      let totalKm = 0;
      let gasChargedKg = 0;
      let gasRecoveredKg = 0;
      let partsApplied = 0;
      let partsReturnedOrPending = 0;

      for (const o of techOrders) {
        if (o.status === 'Concluído') completedOrders += 1;
        else pendingOrders += 1;

        if (o.serviceType === 'Em Garantia') warrantyOrders += 1;
        else if (o.serviceType === 'Fora de Garantia / Orçamento') outOfWarrantyOrders += 1;
        else commissioningOrders += 1;

        if (o.report) {
          totalHours += parseHoursValue(o.report.actionDurationHours);
          if (typeof o.report.distanceKm === 'number' && Number.isFinite(o.report.distanceKm)) {
            totalKm += o.report.distanceKm;
          }
          const fg = o.report.fluorinatedGas;
          if (fg && fg.gasType !== 'Sem Intervenção') {
            gasChargedKg += parseDecimalNumber(fg.chargedKg);
            gasRecoveredKg += parseDecimalNumber(fg.recoveredKg);
          }
        }

        for (const p of o.requestedParts ?? []) {
          if (p.status === 'Aplicada na OT') partsApplied += p.quantity || 1;
          else if (
            p.status === 'Para Devolver ao Dept. Peças' ||
            p.status === 'Devolvida ao Dept. Peças'
          ) {
            partsReturnedOrPending += p.quantity || 1;
          }
        }
      }

      return {
        technicianId: tech.id,
        name: tech.name,
        certNumber: tech.certNumber || 'N/D',
        totalOrders: techOrders.length,
        completedOrders,
        pendingOrders,
        warrantyOrders,
        outOfWarrantyOrders,
        commissioningOrders,
        totalHours,
        totalKm,
        gasChargedKg,
        gasRecoveredKg,
        partsApplied,
        partsReturnedOrPending,
      };
    });
  }, [technicians, filteredOrders, selectedTechId]);

  const fgasEntries: FgasReportEntry[] = useMemo(() => {
    const list: FgasReportEntry[] = [];
    for (const order of filteredOrders) {
      const fg = order.report?.fluorinatedGas;
      if (!fg) continue;
      const chargedKg = parseDecimalNumber(fg.chargedKg);
      const recoveredKg = parseDecimalNumber(fg.recoveredKg);
      const hasGasActivity =
        (fg.applicable && fg.gasType !== 'Sem Intervenção') ||
        chargedKg > 0 ||
        recoveredKg > 0 ||
        fg.leakTestPassed;

      if (!hasGasActivity) continue;

      const assignedTeam = getOrderTechnicians(order, technicians);
      const primaryTech = assignedTeam[0];
      list.push({
        order,
        actionDate: getOrderEffectiveDate(order),
        technicianName:
          assignedTeam.map((t) => t.name).join(' + ') || 'Equipa Save21',
        technicianCert:
          assignedTeam
            .map((t) => t.certNumber)
            .filter(Boolean)
            .join(' / ') ||
          primaryTech?.certNumber ||
          'N/D',
        gasType: fg.gasType,
        chargedKg,
        recoveredKg,
        leakTestPassed: Boolean(fg.leakTestPassed),
      });
    }
    return list.sort((a, b) => b.actionDate.localeCompare(a.actionDate));
  }, [filteredOrders, technicians]);

  const overallTotals = useMemo(() => {
    const total = filteredOrders.length;
    const completed = filteredOrders.filter((o) => o.status === 'Concluído').length;
    const hours = filteredOrders.reduce(
      (acc, o) => acc + parseHoursValue(o.report?.actionDurationHours),
      0
    );
    const km = filteredOrders.reduce(
      (acc, o) => acc + (typeof o.report?.distanceKm === 'number' ? o.report.distanceKm : 0),
      0
    );
    const warranty = filteredOrders.filter((o) => o.serviceType === 'Em Garantia').length;
    const outWarranty = filteredOrders.filter(
      (o) => o.serviceType === 'Fora de Garantia / Orçamento'
    ).length;

    let totalChargedKg = 0;
    let totalRecoveredKg = 0;
    const byGasType = new Map<string, { charged: number; recovered: number; count: number }>();

    for (const item of fgasEntries) {
      totalChargedKg += item.chargedKg;
      totalRecoveredKg += item.recoveredKg;
      const curr = byGasType.get(item.gasType) ?? { charged: 0, recovered: 0, count: 0 };
      curr.charged += item.chargedKg;
      curr.recovered += item.recoveredKg;
      curr.count += 1;
      byGasType.set(item.gasType, curr);
    }

    return {
      total,
      completed,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
      hours,
      km,
      warranty,
      outWarranty,
      totalChargedKg,
      totalRecoveredKg,
      byGasType: Array.from(byGasType.entries()),
    };
  }, [filteredOrders, fgasEntries]);

  return (
    <div className="space-y-6">
      {/* Barra de Filtros do Relatório */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#164E87]" />
            Relatórios Operacionais &amp; Registo F-GAS
          </h2>
          <p className="text-xs text-slate-500">
            Produtividade mensal por técnico, horas em obra e controlo legal de gases fluorados (APA / CENTERM).
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label
              htmlFor="rep-period"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Período
            </label>
            <select
              id="rep-period"
              value={periodPreset}
              onChange={(e) => setPeriodPreset(e.target.value as PeriodPreset)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="this_month">Este Mês</option>
              <option value="prev_month">Mês Anterior</option>
              <option value="last_90">Últimos 90 Dias</option>
              <option value="this_year">Este Ano</option>
              <option value="all">Todo o Histórico</option>
              <option value="custom">Personalizado</option>
            </select>
          </div>

          {periodPreset === 'custom' && (
            <>
              <div>
                <label
                  htmlFor="rep-start"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  De
                </label>
                <input
                  id="rep-start"
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label
                  htmlFor="rep-end"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Até
                </label>
                <input
                  id="rep-end"
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="rep-tech"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Técnico
            </label>
            <select
              id="rep-tech"
              value={selectedTechId}
              onChange={(e) => setSelectedTechId(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="ALL">Todos os técnicos</option>
              {technicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* KPIs do Período */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>OTs no Período</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {overallTotals.completed}{' '}
            <span className="text-sm font-medium text-slate-500">
              / {overallTotals.total} ({overallTotals.completionRate}%)
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Garantia: {overallTotals.warranty} · Fora Garantia: {overallTotals.outWarranty}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tempo &amp; Deslocação</span>
            <Clock className="h-4 w-4 text-[#164E87]" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#164E87] tabular-nums">
            {overallTotals.hours.toFixed(1)} h
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {overallTotals.km.toFixed(0)} km percorridos em obra
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Gás Fluorado Carregado</span>
            <Flame className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-amber-800 font-mono tabular-nums">
            {overallTotals.totalChargedKg.toFixed(2)} kg
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {fgasEntries.length} intervenção(ões) F-GAS registadas
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Gás Recuperado</span>
            <Package className="h-4 w-4 text-teal-700" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-teal-800 font-mono tabular-nums">
            {overallTotals.totalRecoveredKg.toFixed(2)} kg
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {overallTotals.byGasType.length > 0
              ? overallTotals.byGasType.map(([g, d]) => `${g}: ${d.charged.toFixed(2)}kg`).join(' · ')
              : 'Sem movimentos no período'}
          </p>
        </div>
      </div>

      {/* Secção 1: Produtividade por Técnico */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Wrench className="h-4 w-4 text-[#164E87]" />
              Resumo Operacional por Técnico
            </h3>
            <p className="text-xs text-slate-500">
              Volume de intervenções, horas, quilómetros, peças aplicadas/devolvidas e gases fluorados.
            </p>
          </div>
          <button
            type="button"
            disabled={techStatsRows.length === 0}
            onClick={() => downloadTechnicianReportCsv(techStatsRows, dateBounds.label)}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#164E87]" />
            Exportar Resumo CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="py-2.5 px-3.5">Técnico / FLU</th>
                <th className="py-2.5 px-3 text-center">Atribuídas</th>
                <th className="py-2.5 px-3 text-center">Concluídas</th>
                <th className="py-2.5 px-3 text-center">Garantia / Fora</th>
                <th className="py-2.5 px-3 text-right">Horas</th>
                <th className="py-2.5 px-3 text-right">Km</th>
                <th className="py-2.5 px-3 text-right">Gás (Car./Rec.)</th>
                <th className="py-2.5 px-3.5 text-right">Peças (Apl./Dev.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {techStatsRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Sem técnicos selecionados.
                  </td>
                </tr>
              ) : (
                techStatsRows.map((row) => (
                  <tr key={row.technicianId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3.5">
                      <p className="font-semibold text-slate-900">{row.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{row.certNumber}</p>
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold tabular-nums">
                      {row.totalOrders}
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold text-emerald-700 tabular-nums">
                      {row.completedOrders}
                    </td>
                    <td className="py-2.5 px-3 text-center text-slate-600 tabular-nums">
                      {row.warrantyOrders} / {row.outOfWarrantyOrders}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {row.totalHours.toFixed(1)}h
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {row.totalKm.toFixed(0)} km
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {row.gasChargedKg.toFixed(2)} / {row.gasRecoveredKg.toFixed(2)} kg
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                      {row.partsApplied} / {row.partsReturnedOrPending}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Secção 2: Mapa de Gases Fluorados (F-GAS) */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4 text-[#164E87]" />
              Mapa Legal de Gases Fluorados (F-GAS) ({fgasEntries.length})
            </h3>
            <p className="text-xs text-slate-500">
              Registo pronto a exportar para Excel / Contabilidade / reporte anual APA e CENTERM.
            </p>
          </div>
          <button
            type="button"
            disabled={fgasEntries.length === 0}
            onClick={() => downloadFgasCsv(fgasEntries, dateBounds.label)}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#123F6D] disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar Mapa F-GAS (CSV)
          </button>
        </div>

        {fgasEntries.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Não existem intervenções com movimento de gases fluorados no período selecionado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3.5">Data / OT</th>
                  <th className="py-2.5 px-3">Cliente / Equipamento</th>
                  <th className="py-2.5 px-3">Técnico / FLU</th>
                  <th className="py-2.5 px-3">Gás</th>
                  <th className="py-2.5 px-3 text-right">Carga (kg)</th>
                  <th className="py-2.5 px-3 text-right">Recup. (kg)</th>
                  <th className="py-2.5 px-3.5 text-center">Estanqueidade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {fgasEntries.map((entry) => (
                  <tr
                    key={entry.order.id}
                    onClick={() => onEditOrder(entry.order)}
                    className="hover:bg-blue-50/40 cursor-pointer"
                  >
                    <td className="py-2.5 px-3.5">
                      <p className="font-mono font-bold text-[#164E87]">{entry.order.orderNumber}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatDatePt(entry.actionDate)}
                      </p>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-900 truncate max-w-[220px]">
                        {entry.order.customer.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate max-w-[220px]">
                        {entry.order.equipment.brand} · S/N:{' '}
                        {entry.order.report?.confirmedSerialNumber ||
                          entry.order.equipment.serialNumber ||
                          'N/D'}
                      </p>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-medium text-slate-800">{entry.technicianName}</p>
                      <p className="font-mono text-[11px] text-slate-500">{entry.technicianCert}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                      {entry.gasType}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-amber-800 tabular-nums">
                      {entry.chargedKg.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-teal-800 tabular-nums">
                      {entry.recoveredKg.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3.5 text-center">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${
                          entry.leakTestPassed
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {entry.leakTestPassed ? 'Conforme' : 'N/A'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
