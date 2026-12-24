import React from 'react';
import { ExternalLink, LogOut, ShieldAlert } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { AmbientParticles } from './AmbientParticles';

interface UnauthorizedViewProps {
  email: string;
  expired?: boolean;
  onSignOut: () => void;
}

export const UnauthorizedView: React.FC<UnauthorizedViewProps> = ({
  email,
  expired,
  onSignOut,
}) => {
  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F8FAFC] flex items-center justify-center p-5 relative">
      <AmbientParticles density={32} />
      <div className="max-w-md w-full glass-panel border rounded-xl p-7 text-center space-y-5 relative z-10 neon-amber-border">
        <div className="flex justify-center">
          <BrandMark size={44} />
        </div>

        <div className="w-10 h-10 rounded-lg bg-[#F7931A]/10 text-[#F7931A] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-5 h-5" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-[#F8FAFC]">
            {expired
              ? 'Seu acesso expirou'
              : 'Acesso exclusivo para alunos do Mestre do Bitcoin'}
          </h1>
          <p className="text-sm text-[#94A3B8] leading-relaxed">
            {expired ? (
              <>
                A assinatura vinculada a <span className="text-[#F8FAFC] font-mono text-xs">{email}</span> não está ativa no momento. Renove para continuar usando as ferramentas.
              </>
            ) : (
              <>
                O e-mail <span className="text-[#F8FAFC] font-mono text-xs">{email}</span> ainda não consta na lista de alunos ativos.
              </>
            )}
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          <a
            href="https://discipulodesatoshi.com.br/mestre/"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#F7931A] text-[#090B0E] text-sm font-semibold hover:bg-[#FF9F2E] transition-colors"
          >
            Conhecer o Mestre do Bitcoin
            <ExternalLink className="w-4 h-4" />
          </a>

          <button
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#090B0E] border border-[#1E2430] text-sm font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sair / Trocar conta
          </button>
        </div>
      </div>
    </div>
  );
};
