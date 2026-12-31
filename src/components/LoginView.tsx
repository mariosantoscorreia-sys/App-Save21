import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { LoginDirectoryPayload, serverApi } from '../services/api';
import { AuthSession, BRANDS, PublicManagerProfile, Technician, UserRole } from '../types';
import { Save21Logo } from './Save21Logo';

interface LoginViewProps {
  technicians: Technician[];
  managers: PublicManagerProfile[];
  onLogin: (session: AuthSession) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ technicians, managers, onLogin }) => {
  const [directory, setDirectory] = useState<LoginDirectoryPayload | null>(null);
  const [selectedRole, setSelectedRole] = useState<UserRole>('gestor');
  const [selectedManagerId, setSelectedManagerId] = useState<string>(managers[0]?.id ?? 'ges-01');
  const [selectedTechId, setSelectedTechId] = useState<string>(technicians[0]?.id ?? 'tec-01');
  const [operatorCode, setOperatorCode] = useState<string>('');
  const [techPin, setTechPin] = useState<string>('');
  const [loginError, setLoginError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showDemoAccess, setShowDemoAccess] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    serverApi
      .getDirectory()
      .then((data) => {
        if (!active) return;
        setDirectory(data);
        if (data.managers.length > 0) {
          setSelectedManagerId((curr) =>
            data.managers.some((m) => m.id === curr) ? curr : data.managers[0].id
          );
        }
        if (data.technicians.length > 0) {
          setSelectedTechId((curr) =>
            data.technicians.some((t) => t.id === curr) ? curr : data.technicians[0].id
          );
        }
      })
      .catch(() => {
        // Offline fallback para props locais em cache se existirem
      });
    return () => {
      active = false;
    };
  }, []);

  const availableManagers =
    directory?.managers ??
    managers.map((m) => ({ id: m.id, name: m.name, roleTitle: m.roleTitle }));
  const availableTechnicians =
    directory?.technicians ?? technicians.map((t) => ({ id: t.id, name: t.name }));
  const demoEnabled = Boolean(directory?.demoEnabled);

  const selectedManager =
    availableManagers.find((m) => m.id === selectedManagerId) ?? availableManagers[0];
  const selectedTech =
    availableTechnicians.find((t) => t.id === selectedTechId) ?? availableTechnicians[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsSubmitting(true);

    try {
      const { session } = await serverApi.login({
        role: selectedRole,
        operatorCode: selectedRole === 'gestor' ? operatorCode : undefined,
        managerId: selectedRole === 'gestor' ? selectedManager?.id : undefined,
        technicianId: selectedRole === 'tecnico' ? selectedTech?.id : undefined,
        pin: selectedRole === 'tecnico' ? techPin : undefined,
        isDemo: false,
      });
      onLogin(session);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg) {
        setLoginError(msg);
      } else {
        setLoginError('Não foi possível validar o acesso no servidor Save21. Verifique a ligação.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickDemoGestor = async () => {
    if (!selectedManager || !demoEnabled) return;
    setLoginError('');
    setIsSubmitting(true);
    try {
      const { session } = await serverApi.login({
        role: 'gestor',
        managerId: selectedManager.id,
        isDemo: true,
      });
      onLogin(session);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Acesso demo indisponível.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickDemoTecnico = async () => {
    if (!demoEnabled) return;
    setLoginError('');
    const tech = availableTechnicians.find((t) => t.id === selectedTechId) ?? availableTechnicians[0];
    if (!tech) {
      setLoginError('Ainda não existem técnicos registados. Entre como Gestor para adicionar técnicos.');
      return;
    }
    setIsSubmitting(true);
    try {
      const { session } = await serverApi.login({
        role: 'tecnico',
        technicianId: tech.id,
        isDemo: true,
      });
      onLogin(session);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Acesso demo indisponível.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EEF2F7] flex flex-col lg:grid lg:grid-cols-12">
      {/* Painel Institucional Esquerdo */}
      <div className="bg-gradient-to-br from-[#164E87] via-[#1B5C9B] to-[#1E6BB8] text-white px-5 py-6 sm:px-8 sm:py-8 lg:col-span-5 lg:px-12 lg:py-12 flex flex-col justify-between shadow-sm">
        <div>
          <Save21Logo variant="light" size="lg" />

          <div className="mt-6 lg:mt-12 max-w-md">
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
              Portal Interno · Grupo EFCIS
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
              Gestão de Assistência Técnica AVAC
            </h1>
            <p className="mt-3 text-sm sm:text-base text-blue-100 leading-relaxed">
              Assistência técnica em garantia às empresas do Grupo EFCIS — ordens de trabalho,
              agendamentos, gases fluorados, folhas de serviço A4 e faturação num só lugar.
            </p>
          </div>

          <div className="mt-6 lg:mt-9 hidden sm:block max-w-md">
            <div className="rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-100">
                <ShieldCheck className="h-4 w-4 text-sky-200 shrink-0" />
                Marcas Assistidas
              </div>
              <ul className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-white/95">
                {[...BRANDS]
                  .sort((a, b) => a.localeCompare(b, 'pt'))
                  .map((brand) => (
                    <li key={brand} className="whitespace-nowrap">
                      {brand}
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-6 lg:mt-10 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 max-w-md">
          <div className="inline-flex items-center rounded-lg bg-white px-3 py-1.5 shadow-2xs shrink-0">
            <img
              src="/assets/aistudio/image_f591a373.png"
              alt="Grupo EFCIS"
              className="h-5 sm:h-5.5 w-auto object-contain select-none"
            />
          </div>
          <p className="hidden lg:block text-[11px] text-blue-100/80 whitespace-nowrap">
            © {new Date().getFullYear()} Save21 · Portugal
          </p>
        </div>
      </div>

      {/* Painel de Autenticação Direito */}
      <div className="flex-1 lg:col-span-7 flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Acesso à Plataforma</h2>
            <p className="mt-1 text-sm text-slate-600">
              Introduza o seu perfil e código PIN pessoal para aceder ao sistema Save21.
            </p>
          </div>

          {/* Seletor de Perfil */}
          <div className="mt-6 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Perfil de acesso">
            <button
              type="button"
              onClick={() => {
                setSelectedRole('gestor');
                setLoginError('');
              }}
              className={`min-h-[56px] flex flex-col items-start justify-center rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                selectedRole === 'gestor'
                  ? 'border-[#164E87] bg-blue-50/90 text-[#164E87] ring-1 ring-[#164E87]/15'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Building2 className="h-4 w-4 shrink-0" />
                <span>Gestor / Receção</span>
              </div>
              <span className="mt-0.5 text-xs text-slate-500">Processos e agendamento</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedRole('tecnico');
                setLoginError('');
              }}
              className={`min-h-[56px] flex flex-col items-start justify-center rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                selectedRole === 'tecnico'
                  ? 'border-[#164E87] bg-blue-50/90 text-[#164E87] ring-1 ring-[#164E87]/15'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <UserCheck className="h-4 w-4 shrink-0" />
                <span>Técnico</span>
              </div>
              <span className="mt-0.5 text-xs text-slate-500">Conta pessoal no terreno</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {loginError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                {loginError}
              </div>
            )}

            {selectedRole === 'tecnico' ? (
              availableTechnicians.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                  Ainda não existem técnicos registados na plataforma. Entre como{' '}
                  <strong>Gestor / Receção</strong> e adicione a sua equipa técnica no separador{' '}
                  <strong>Equipa Técnica</strong>.
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="login-technician"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Conta do Técnico Save21
                    </label>
                    <select
                      id="login-technician"
                      value={selectedTech?.id ?? ''}
                      onChange={(e) => {
                        setSelectedTechId(e.target.value);
                        setTechPin('');
                        setLoginError('');
                      }}
                      className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                    >
                      {availableTechnicians.map((tech) => (
                        <option key={tech.id} value={tech.id}>
                          {tech.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="login-tech-pin"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Código PIN Pessoal ({selectedTech?.name || 'Técnico'})
                    </label>
                    <input
                      id="login-tech-pin"
                      type="password"
                      inputMode="numeric"
                      value={techPin}
                      onChange={(e) => setTechPin(e.target.value)}
                      placeholder="Introduza o seu PIN individual"
                      className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Acesso exclusivo às suas assistências, sem visualização de outros técnicos.
                    </p>
                  </div>
                </>
              )
            ) : (
              <>
                <div>
                  <span className="block text-sm font-medium text-slate-700 mb-1.5">
                    Gestor / Direção Técnica Save21 ({availableManagers.length}{' '}
                    {availableManagers.length === 1 ? 'gestor' : 'gestores'})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {availableManagers.map((manager) => {
                      const isSelected = manager.id === selectedManager?.id;
                      return (
                        <button
                          key={manager.id}
                          type="button"
                          onClick={() => {
                            setSelectedManagerId(manager.id);
                            setLoginError('');
                          }}
                          className={`min-h-[52px] rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[#164E87] bg-blue-50/90 text-[#164E87] ring-1 ring-[#164E87]/15'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <p className="text-xs font-bold truncate">{manager.name}</p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {manager.roleTitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-pin"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Código PIN Pessoal ({selectedManager?.name || 'Gestor'})
                  </label>
                  <input
                    id="login-pin"
                    type="password"
                    value={operatorCode}
                    onChange={(e) => setOperatorCode(e.target.value)}
                    placeholder="PIN pessoal do gestor"
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#164E87] focus:outline-none focus:ring-2 focus:ring-[#164E87]/20"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Pode personalizar o seu PIN a qualquer momento dentro do painel em «Meu PIN».
                  </p>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={
                isSubmitting || (selectedRole === 'tecnico' && availableTechnicians.length === 0)
              }
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#164E87] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123F6D] disabled:opacity-60 transition-colors cursor-pointer shadow-xs"
            >
              <span>
                {isSubmitting
                  ? 'A validar acesso...'
                  : selectedRole === 'gestor'
                    ? `Entrar como ${selectedManager?.name || 'Gestor'}`
                    : `Entrar na Conta de ${selectedTech?.name || 'Técnico'}`}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Acesso Rápido de Demonstração apenas quando explicitamente ativado no servidor */}
          <div className="mt-6 pt-5 border-t border-slate-200">
            {demoEnabled && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDemoAccess((prev) => !prev)}
                  className="w-full flex items-center justify-between text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer py-1"
                >
                  <span>Acesso de Demonstração (Testes)</span>
                  {showDemoAccess ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {showDemoAccess && (
                  <div className="mt-3 mb-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleQuickDemoGestor()}
                      className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Building2 className="h-3.5 w-3.5 text-[#164E87] shrink-0" />
                      Entrar como Gestor
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleQuickDemoTecnico()}
                      className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-medium text-[#164E87] hover:bg-blue-100 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Wrench className="h-3.5 w-3.5 text-[#164E87] shrink-0" />
                      Entrar como Técnico
                    </button>
                  </div>
                )}
              </>
            )}

            <p className="text-xs text-slate-500">
              Autenticação protegida por sessão e sincronização em tempo real com o servidor da Save21.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
