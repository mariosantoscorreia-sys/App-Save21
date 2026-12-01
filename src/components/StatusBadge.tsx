import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  FileClock,
  PackageOpen,
  Receipt,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { BillingStatus, OrderPriority, OrderStatus, ServiceType } from '../types';

export const StatusLabel: React.FC<{ status: OrderStatus }> = ({ status }) => {
  switch (status) {
    case 'Aguarda Peça':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 text-xs font-semibold text-orange-800 whitespace-nowrap">
          <PackageOpen className="h-3.5 w-3.5 shrink-0 text-orange-600" aria-hidden="true" />
          Aguarda Peça
        </span>
      );
    case 'Concluído':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
          Concluída
        </span>
      );
    case 'Em Diagnóstico':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800 whitespace-nowrap">
          <Wrench className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
          Em Diagnóstico
        </span>
      );
    case 'Agendado':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800 whitespace-nowrap">
          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
          Agendado
        </span>
      );
    case 'Novo':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-900 whitespace-nowrap">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-700" aria-hidden="true" />
          Pedido Novo
        </span>
      );
  }
};

export const PriorityLabel: React.FC<{ priority: OrderPriority }> = ({ priority }) => {
  if (priority !== 'Urgente') return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800 whitespace-nowrap">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
      Urgente
    </span>
  );
};

export const ServiceTypeLabel: React.FC<{ serviceType: ServiceType }> = ({ serviceType }) => {
  if (serviceType === 'Em Garantia') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-900 whitespace-nowrap">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
        Em Garantia
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 whitespace-nowrap">
      {serviceType}
    </span>
  );
};

export const BillingStatusLabel: React.FC<{ status: BillingStatus }> = ({ status }) => {
  switch (status) {
    case 'Faturada':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 whitespace-nowrap">
          <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
          Faturada
        </span>
      );
    case 'Emitida':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-900 whitespace-nowrap">
          <Receipt className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
          Folha Emitida
        </span>
      );
    case 'Rascunho':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 whitespace-nowrap">
          <FileClock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
          Rascunho Faturação
        </span>
      );
  }
};

