import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#164E87]/25 bg-[#164E87]/8 px-3 py-1.5 text-xs font-semibold text-[#164E87] hover:bg-[#164E87]/15 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Instalar App</span>
        <span className="sm:hidden">Instalar</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#164E87]/25 bg-[#164E87]/8 px-3 py-1.5 text-xs font-semibold text-[#164E87] hover:bg-[#164E87]/15 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Instalar no iPhone</span>
          <span className="sm:hidden">App iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Instalar Save21 no iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
                <li>
                  Toque no botão <strong>Partilhar</strong> (quadrado com seta para cima) na barra
                  do Safari.
                </li>
                <li>
                  Deslize para baixo e selecione <strong>Adicionar ao ecrã principal</strong>.
                </li>
                <li>
                  Toque em <strong>Adicionar</strong> para abrir a Save21 em ecrã completo como
                  aplicação.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-lg bg-[#164E87] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123F6D] cursor-pointer"
              >
                Percebido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
