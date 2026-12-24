import React from 'react';
import { ExternalLink, X } from 'lucide-react';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-[#11141B] border border-[#1E2430] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#F8FAFC]">Como usar o Hub</h2>
            <p className="text-xs text-[#94A3B8] mt-1">
              Mestre do Bitcoin · Discípulo de Satoshi
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#161A23] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 text-sm text-[#94A3B8] leading-relaxed">
          <div className="pb-4 border-b border-[#1E2430]">
            <h3 className="text-[#F8FAFC] font-medium mb-1">01. Radar das Corretora$</h3>
            <p>
              Informe o valor em Reais e escolha o destino (deixar na corretora, sacar on-chain ou via Lightning).
              O ranking usa cotações reais em tempo real somadas às taxas e ao spread estimado para mostrar onde chegam mais Satoshis líquidos.
            </p>
          </div>

          <div className="pb-4 border-b border-[#1E2430]">
            <h3 className="text-[#F8FAFC] font-medium mb-1">02. Fora do Radar</h3>
            <p>
              Compare plataformas P2P sem KYC lado a lado com o preço spot real do BTC/BRL.
              Filtre por privacidade máxima, Pix ou iniciantes e abra o passo a passo de segurança antes de operar.
            </p>
          </div>

          <div className="pb-4 border-b border-[#1E2430]">
            <h3 className="text-[#F8FAFC] font-medium mb-1">03. DCA Turbo</h3>
            <p>
              Combina 4 indicadores reais (Mayer Multiple sobre a MM200, RSI de 14 dias, queda desde a máxima histórica e Fear &amp; Greed) em uma nota de 0 a 100.
              Quanto maior a nota, maior o desconto histórico e mais forte pode ser o multiplicador do seu aporte planejado.
            </p>
          </div>

          <p className="text-xs text-[#94A3B8]">
            Aviso educativo: os cálculos refletem dados públicos de mercado e estimativas configuráveis de taxas. Não constitui recomendação financeira.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <a
            href="https://discipulodesatoshi.com.br/mestre/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#F7931A] hover:text-[#FF9F2E] transition-colors"
          >
            Página oficial Mestre do Bitcoin
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#161A23] border border-[#1E2430] text-sm font-medium text-[#F8FAFC] hover:border-[#2D3648] transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
