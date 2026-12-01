import React, { useState } from 'react';
import { Save, Trash2, X } from 'lucide-react';
import { Technician } from '../types';
import { SignaturePad } from './SignaturePad';

interface TechnicianFormModalProps {
  initialTechnician?: Technician;
  canDelete?: boolean;
  onSave: (technician: Technician) => void;
  onDelete?: (technicianId: string) => void;
  onClose: () => void;
}

export const TechnicianFormModal: React.FC<TechnicianFormModalProps> = ({
  initialTechnician,
  canDelete = false,
  onSave,
  onDelete,
  onClose,
}) => {
  const isEditing = Boolean(initialTechnician);

  const [name, setName] = useState(initialTechnician?.name ?? '');
  const [phone, setPhone] = useState(initialTechnician?.phone ?? '');
  const [certNumber, setCertNumber] = useState(initialTechnician?.certNumber ?? '');
  const [email, setEmail] = useState(initialTechnician?.email ?? '');
  const [pin, setPin] = useState(
    initialTechnician?.pin ?? String(2100 + Math.floor(Math.random() * 89 + 11))
  );
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | undefined>(
    initialTechnician?.signatureDataUrl
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setErrorMsg('Preencha os campos obrigatórios: Nome e Telemóvel.');
      return;
    }
    if (!pin.trim() || pin.trim().length < 4) {
      setErrorMsg('Defina um Código PIN pessoal com pelo menos 4 caracteres para a conta do técnico.');
      return;
    }

    const generatedEmail =
      email.trim() ||
      `${name
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '.')}@save21.pt`;

    onSave({
      id: initialTechnician?.id ?? `tec-${Date.now()}`,
      name: name.trim(),
      phone: phone.trim(),
      certNumber: certNumber.trim() || 'Por preencher',
      email: generatedEmail,
      pin: pin.trim(),
      signatureDataUrl,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tech-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="tech-modal-title" className="text-lg font-bold text-slate-900">
              {isEditing ? 'Editar Dados do Técnico' : 'Adicionar Novo Técnico'}
            </h2>
            <p className="text-xs text-slate-500">
              Equipa Técnica Save21 · Técnico de AVAC e Certificação F-Gas
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nome Completo *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Artur Ribeiro"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Telemóvel *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="912 340 101"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nº Certificação Gases Fluorados
              </label>
              <input
                type="text"
                value={certNumber}
                onChange={(e) => setCertNumber(e.target.value)}
                placeholder="Ex: GF-PT-04821"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email de Acesso da Conta
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome.tecnico@save21.pt"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Código PIN Pessoal *
              </label>
              <input
                type="text"
                required
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Ex: 2101"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>
          </div>

          <div className="rounded-lg border border-[#164E87]/20 bg-[#164E87]/5 px-3 py-2 text-xs text-slate-700">
            Função: <strong className="text-[#164E87]">Técnico de AVAC</strong> · Acesso individual exclusivo às suas OTs.
          </div>

          <div className="pt-1">
            <p className="block text-xs font-medium text-slate-700 mb-1.5">
              Assinatura Digital do Técnico (Assinatura Téc. Save21)
            </p>
            <SignaturePad
              key={initialTechnician?.id ?? 'new-tech'}
              value={signatureDataUrl}
              onChange={setSignatureDataUrl}
              caption="Pré-preenchida automaticamente nas folhas de serviço do técnico"
              compact
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            {isEditing && canDelete && onDelete && initialTechnician ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDelete(initialTechnician.id)}
                    className="min-h-[40px] rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                  >
                    Confirmar Remoção
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5 ml-auto">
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
                Guardar Dados
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
