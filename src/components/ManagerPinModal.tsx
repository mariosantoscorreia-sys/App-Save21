import React, { useState } from 'react';
import { KeyRound, Save, X } from 'lucide-react';
import { serverApi } from '../services/api';

interface ManagerPinModalProps {
  managerId: string;
  managerName: string;
  onSuccess: () => void;
  onClose: () => void;
}

export const ManagerPinModal: React.FC<ManagerPinModalProps> = ({
  managerId,
  managerName,
  onSuccess,
  onClose,
}) => {
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedNew = newPin.trim();
    if (trimmedNew.length < 4) {
      setErrorMsg('O novo PIN deve ter pelo menos 4 caracteres.');
      return;
    }
    if (trimmedNew !== confirmPin.trim()) {
      setErrorMsg('A confirmação do novo PIN não coincide.');
      return;
    }

    setIsSaving(true);
    try {
      await serverApi.updateManagerPin(managerId, currentPin.trim(), trimmedNew);
      onSuccess();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar o PIN no servidor da empresa.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manager-pin-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-blue-50 text-[#164E87] flex items-center justify-center shrink-0">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 id="manager-pin-modal-title" className="text-base font-bold text-slate-900">
                Alterar PIN Pessoal
              </h2>
              <p className="text-xs text-slate-500">{managerName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {errorMsg}
            </div>
          )}

          <div>
            <label htmlFor="pin-current" className="block text-xs font-medium text-slate-700 mb-1">
              PIN Atual (ou Código Geral de Operador)
            </label>
            <input
              id="pin-current"
              type="password"
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value)}
              placeholder="Introduza o código atual"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div>
            <label htmlFor="pin-new" className="block text-xs font-medium text-slate-700 mb-1">
              Novo PIN Pessoal (mín. 4 caracteres)
            </label>
            <input
              id="pin-new"
              type="password"
              required
              minLength={4}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Novo PIN secreto"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div>
            <label htmlFor="pin-confirm" className="block text-xs font-medium text-slate-700 mb-1">
              Confirmar Novo PIN
            </label>
            <input
              id="pin-confirm"
              type="password"
              required
              minLength={4}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              placeholder="Repita o novo PIN"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#164E87] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {isSaving ? 'A guardar...' : 'Guardar Novo PIN'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
