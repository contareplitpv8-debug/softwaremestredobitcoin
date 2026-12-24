import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1E2430] bg-[#11141B] text-[#F8FAFC] text-xs font-medium hover:border-[#F7931A]/50 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-[#F7931A]" />
        Instalar app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1E2430] bg-[#11141B] text-[#F8FAFC] text-xs font-medium hover:border-[#F7931A]/50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#F7931A]" />
          Instalar
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setShowGuide(false)}>
            <div
              className="w-full max-w-sm rounded-xl bg-[#11141B] border border-[#1E2430] p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#F8FAFC]">Instalar no iPhone / iPad</h3>
                <button
                  onClick={() => setShowGuide(false)}
                  aria-label="Fechar"
                  className="p-1 text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-3 text-sm text-[#94A3B8] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-[#F7931A] text-xs mt-0.5">1.</span>
                  <span>
                    Toque no botão <strong className="text-[#F8FAFC] inline-flex items-center gap-1"><Share className="w-3.5 h-3.5" /> Compartilhar</strong> na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-[#F7931A] text-xs mt-0.5">2.</span>
                  <span>
                    Role para baixo e toque em <strong className="text-[#F8FAFC]">Adicionar à Tela de Início</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-[#F7931A] text-xs mt-0.5">3.</span>
                  <span>
                    Confirme em <strong className="text-[#F8FAFC]">Adicionar</strong> para abrir como aplicativo nativo.
                  </span>
                </li>
              </ol>
              <button
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 rounded-lg bg-[#F7931A] text-[#090B0E] text-sm font-semibold hover:bg-[#FF9F2E] transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
