import React, { useState } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { BillingUnit, CatalogPart, PricingCatalog } from '../types';
import { BILLING_UNITS } from '../utils/billingDefaults';

interface PricingCatalogModalProps {
  catalog: PricingCatalog;
  onSave: (updated: PricingCatalog) => void;
  onClose: () => void;
}

export const PricingCatalogModal: React.FC<PricingCatalogModalProps> = ({
  catalog,
  onSave,
  onClose,
}) => {
  const [laborHourlyRate, setLaborHourlyRate] = useState(catalog.laborHourlyRate);
  const [travelPerKmRate, setTravelPerKmRate] = useState(catalog.travelPerKmRate);
  const [travelFixedRate, setTravelFixedRate] = useState(catalog.travelFixedRate);
  const [gasRatesPerKg, setGasRatesPerKg] = useState<Record<string, number>>({
    ...catalog.gasRatesPerKg,
  });
  const [commonParts, setCommonParts] = useState<CatalogPart[]>(
    catalog.commonParts.map((p) => ({ ...p }))
  );

  const handleAddPart = () => {
    setCommonParts((prev) => [
      ...prev,
      {
        id: `cat-${Date.now()}`,
        description: '',
        reference: '',
        unit: 'un',
        unitPrice: 0,
      },
    ]);
  };

  const handleUpdatePart = (idx: number, patch: Partial<CatalogPart>) => {
    setCommonParts((prev) =>
      prev.map((part, i) => (i === idx ? { ...part, ...patch } : part))
    );
  };

  const handleDeletePart = (idx: number) => {
    setCommonParts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...catalog,
      laborHourlyRate: Math.max(0, Number(laborHourlyRate) || 0),
      travelPerKmRate: Math.max(0, Number(travelPerKmRate) || 0),
      travelFixedRate: Math.max(0, Number(travelFixedRate) || 0),
      gasRatesPerKg,
      commonParts: commonParts.filter((p) => p.description.trim().length > 0),
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="catalog-modal-title"
    >
      <div className="w-full sm:max-w-3xl max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="catalog-modal-title" className="text-lg font-bold text-slate-900">
              Preçário Base Save21 AVAC
            </h2>
            <p className="text-xs text-slate-500">
              Valores aplicados automaticamente ao gerar novas Folhas de Faturação.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar preçário"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
          {/* Tarifas Base */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mão de Obra Técnica (€/h)
              </label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={laborHourlyRate}
                onChange={(e) => setLaborHourlyRate(parseFloat(e.target.value) || 0)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-[#164E87] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Deslocação por Km (€/km)
              </label>
              <input
                type="number"
                min={0}
                step="0.05"
                value={travelPerKmRate}
                onChange={(e) => setTravelPerKmRate(parseFloat(e.target.value) || 0)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-[#164E87] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Deslocação Taxa Fixa (€/serv)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={travelFixedRate}
                onChange={(e) => setTravelFixedRate(parseFloat(e.target.value) || 0)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-[#164E87] focus:outline-none"
              />
            </div>
          </div>

          {/* Gases Fluorados */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Tarifas de Fluido Frigorígeno (€/kg)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              {Object.entries(gasRatesPerKg).map(([gas, price]) => (
                <div key={gas} className="rounded-lg border border-slate-200 p-2 bg-slate-50">
                  <label className="block text-[11px] font-bold text-slate-800 mb-1 font-mono">
                    {gas}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={price}
                    onChange={(e) =>
                      setGasRatesPerKg((prev) => ({
                        ...prev,
                        [gas]: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-full min-h-[36px] rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Peças e Serviços Frequentes */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Catálogo Rápido de Peças e Serviços
              </h3>
              <button
                type="button"
                onClick={handleAddPart}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#164E87]/25 bg-[#164E87]/8 px-2.5 py-1 text-xs font-semibold text-[#164E87] hover:bg-[#164E87]/15 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar Artigo
              </button>
            </div>

            <div className="space-y-2">
              {commonParts.map((part, idx) => (
                <div
                  key={part.id}
                  className="grid grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 p-2 bg-slate-50/70"
                >
                  <input
                    type="text"
                    value={part.description}
                    onChange={(e) => handleUpdatePart(idx, { description: e.target.value })}
                    placeholder="Descrição da peça / serviço"
                    className="col-span-12 sm:col-span-5 min-h-[38px] rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={part.reference}
                    onChange={(e) => handleUpdatePart(idx, { reference: e.target.value })}
                    placeholder="Referência"
                    className="col-span-5 sm:col-span-2 min-h-[38px] rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                  />
                  <select
                    value={part.unit}
                    onChange={(e) =>
                      handleUpdatePart(idx, { unit: e.target.value as BillingUnit })
                    }
                    className="col-span-3 sm:col-span-2 min-h-[38px] rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    {BILLING_UNITS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.value}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={part.unitPrice}
                    onChange={(e) =>
                      handleUpdatePart(idx, { unitPrice: parseFloat(e.target.value) || 0 })
                    }
                    className="col-span-3 sm:col-span-2 min-h-[38px] rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-right tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeletePart(idx)}
                    aria-label="Remover artigo"
                    className="col-span-1 min-h-[38px] inline-flex items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#164E87] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
            >
              <Save className="h-4 w-4" />
              Guardar Preçário
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
