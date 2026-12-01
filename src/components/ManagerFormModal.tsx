import React, { useState } from 'react';
import { Save, ShieldCheck, Trash2, X } from 'lucide-react';
import { PublicManagerProfile } from '../types';

interface ManagerFormModalProps {
  initialManager?: PublicManagerProfile;
  canDelete: boolean;
  isCurrentSession?: boolean;
  onSave: (payload: {
    id: string;
    name: string;
    roleTitle: string;
    email: string;
    pin?: string;
  }) => Promise<void> | void;
  onDelete?: (managerId: string) => Promise<void> | void;
  onClose: () => void;
}

export const ManagerFormModal: React.FC<ManagerFormModalProps> = ({
  initialManager,
  canDelete,
  isCurrentSession = false,
  onSave,
  onDelete,
  onClose,
}) => {
  const isEditing = Boolean(initialManager);

  const [name, setName] = useState(initialManager?.name ?? '');
  const [roleTitle, setRoleTitle] = useState(
    initialManager?.roleTitle ?? 'Gestão Técnica & Agendamento'
  );
  const [email, setEmail] = useState(initialManager?.email ?? '');
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    const trimmedRole = roleTitle.trim();
    const trimmedPin = pin.trim();

    if (!trimmedName || !trimmedRole) {
      setErrorMsg('Preencha o Nome Completo e o Cargo / Função do gestor.');
      return;
    }

    if (!isEditing && trimmedPin.length < 4) {
      setErrorMsg('Defina um Código PIN pessoal com pelo menos 4 caracteres para o novo gestor.');
      return;
    }

    if (isEditing && trimmedPin.length > 0 && trimmedPin.length < 4) {
      setErrorMsg('Se pretender alterar o PIN, introduza pelo menos 4 caracteres.');
      return;
    }

    const emailSlug = trimmedName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
      .replace(/\s+/g, '.');

    const generatedEmail = email.trim() || `${emailSlug || 'gestor'}@save21.pt`;

    setIsSaving(true);
    try {
      await onSave({
        id: initialManager?.id ?? `ges-${Date.now()}`,
        name: trimmedName,
        roleTitle: trimmedRole,
        email: generatedEmail,
        ...(trimmedPin ? { pin: trimmedPin } : {}),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível guardar os dados do gestor no servidor.'
      );
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!initialManager || !onDelete) return;
    setErrorMsg('');
    setIsSaving(true);
    try {
      await onDelete(initialManager.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível remover o gestor do servidor.'
      );
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manager-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-blue-50 text-[#164E87] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 id="manager-modal-title" className="text-lg font-bold text-slate-900">
                {isEditing ? 'Editar Conta de Gestor' : 'Adicionar Novo Gestor'}
              </h2>
              <p className="text-xs text-slate-500">
                Direção Técnica &amp; Gestão Save21 · Acesso completo à plataforma
              </p>
            </div>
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
            <label htmlFor="mgr-name" className="block text-xs font-medium text-slate-700 mb-1">
              Nome Completo *
            </label>
            <input
              id="mgr-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Eng.ª Rita Almeida"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div>
            <label htmlFor="mgr-role" className="block text-xs font-medium text-slate-700 mb-1">
              Cargo / Função *
            </label>
            <input
              id="mgr-role"
              type="text"
              required
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="Ex: Gestão Técnica & Agendamento"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="mgr-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email Corporativo
              </label>
              <input
                id="mgr-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@save21.pt"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>

            <div>
              <label htmlFor="mgr-pin" className="block text-xs font-medium text-slate-700 mb-1">
                {isEditing ? 'Novo PIN (opcional)' : 'Código PIN Pessoal *'}
              </label>
              <input
                id="mgr-pin"
                type="password"
                required={!isEditing}
                minLength={isEditing ? undefined : 4}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={isEditing ? 'Vazio = mantém atual' : 'Mín. 4 caracteres'}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
              />
            </div>
          </div>

          <div className="rounded-lg border border-[#164E87]/20 bg-[#164E87]/5 px-3 py-2 text-xs text-slate-700">
            Perfil: <strong className="text-[#164E87]">Gestor / Direção Técnica</strong> · Pode criar e
            agendar OTs, gerir equipa técnica, preçário e faturação.
          </div>

          {isEditing && isCurrentSession && (
            <p className="text-[11px] text-slate-500">
              Esta é a conta com sessão iniciada atualmente. Para a remover, entre com outro gestor.
            </p>
          )}

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            {isEditing && canDelete && !isCurrentSession && onDelete && initialManager ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleConfirmDelete()}
                    className="min-h-[40px] rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                  >
                    Confirmar Remoção
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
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
                disabled={isSaving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#164E87] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123F6D] disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {isSaving ? 'A guardar...' : 'Guardar Gestor'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
