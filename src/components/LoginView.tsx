import React, { useState } from 'react';
import { ArrowRight, ExternalLink, Lock, Radar, Shield, Gauge, UserPlus } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { MarketData } from '../types';
import { formatBrl, formatPct } from '../utils/formatters';
import { BrandMark } from './BrandMark';
import { AmbientParticles } from './AmbientParticles';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'student';
  planType: 'annual' | 'lifetime';
  expiresAt: string;
}

interface LoginViewProps {
  market: MarketData | null;
  needsSetup: boolean;
  suggestedEmail: string;
  onAuthenticated: (user: SessionUser) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  market,
  needsSetup,
  suggestedEmail,
  onAuthenticated,
}) => {
  const [email, setEmail] = useState(needsSetup ? suggestedEmail : '');
  const [name, setName] = useState(needsSetup ? 'Administrador' : '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const body = needsSetup
        ? { email: email.trim().toLowerCase(), name: name.trim() || 'Administrador', password }
        : { email: email.trim().toLowerCase(), password };

      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (json?.code === 'expired') {
          setErrorMsg('Seu acesso expirou ou foi revogado. Fale com o suporte para renovar.');
        } else {
          setErrorMsg(String(json?.error || 'Não foi possível entrar. Verifique seus dados.'));
        }
        return;
      }

      if (json?.token && json?.user) {
        setAuthToken(String(json.token));
        onAuthenticated(json.user as SessionUser);
      }
    } catch {
      setErrorMsg('Falha ao conectar com o servidor. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F8FAFC] flex flex-col justify-between p-5 sm:p-8 relative">
      <AmbientParticles density={48} />
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4 relative z-10">
        <div className="flex items-center gap-3">
          <BrandMark size={34} />
          <div>
            <div className="text-sm font-semibold tracking-tight text-[#F8FAFC]">
              Mestre do Bitcoin
            </div>
            <div className="text-[11px] text-[#94A3B8]">Discípulo de Satoshi</div>
          </div>
        </div>

        {market?.spotBrl && (
          <div className="text-right font-mono tabular-nums">
            <div className="text-xs text-[#F8FAFC] font-medium">
              BTC {formatBrl(market.spotBrl, 0)}
            </div>
            {market.change24hPct != null && (
              <div
                className={`text-[11px] ${
                  market.change24hPct >= 0 ? 'text-[#10B981]' : 'text-[#94A3B8]'
                }`}
              >
                {formatPct(market.change24hPct, 2, true)} (24h)
              </div>
            )}
          </div>
        )}
      </div>

      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center py-10 relative z-10">
        <div className="lg:col-span-7 space-y-6">
          <div className="text-xs font-medium text-[#F7931A] neon-amber-text">
            {needsSetup ? 'Primeiro acesso · Configuração inicial' : 'Área exclusiva para alunos'}
          </div>
          <h1
            className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[#F8FAFC]"
            style={{ textWrap: 'balance' }}
          >
            Soberania prática em Bitcoin em menos de 10 segundos.
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8] max-w-xl leading-relaxed">
            Acesse o hub oficial com cotações reais das corretoras brasileiras, comparador P2P sem KYC e o termômetro objetivo de aportes DCA Turbo.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#1E2430]">
            <div className="space-y-1.5 pt-3">
              <Radar className="w-4 h-4 text-[#F7931A]" />
              <div className="text-sm font-medium text-[#F8FAFC]">Radar BTC/BRL</div>
              <div className="text-xs text-[#94A3B8]">
                Onde seu Real rende mais satoshis líquidos hoje.
              </div>
            </div>
            <div className="space-y-1.5 pt-3">
              <Shield className="w-4 h-4 text-[#10B981]" />
              <div className="text-sm font-medium text-[#F8FAFC]">Fora do Radar</div>
              <div className="text-xs text-[#94A3B8]">
                Opções P2P lado a lado com guia de privacidade.
              </div>
            </div>
            <div className="space-y-1.5 pt-3">
              <Gauge className="w-4 h-4 text-[#F7931A]" />
              <div className="text-sm font-medium text-[#F8FAFC]">DCA Turbo</div>
              <div className="text-xs text-[#94A3B8]">
                Nota matemática de 0 a 100 com multiplicador.
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="glass-panel border border-[#1E2430] rounded-xl p-6 sm:p-7 space-y-5 neon-amber-border">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#F8FAFC] font-semibold text-lg">
                {needsSetup ? (
                  <UserPlus className="w-4 h-4 text-[#F7931A]" />
                ) : (
                  <Lock className="w-4 h-4 text-[#F7931A]" />
                )}
                <h2>{needsSetup ? 'Criar conta de administrador' : 'Entrar no Hub'}</h2>
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                {needsSetup
                  ? 'Defina o e-mail e a senha do primeiro administrador. Depois você poderá cadastrar e testar contas de alunos diretamente no Painel Admin.'
                  : 'Acesse com seu e-mail e senha cadastrados. Não há cadastro público aberto.'}
              </p>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {needsSetup && (
                <div>
                  <label htmlFor="setup-name" className="block text-xs text-[#94A3B8] mb-1.5">
                    Nome
                  </label>
                  <input
                    id="setup-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#090B0E] border border-[#1E2430] text-sm text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#F7931A] transition-colors"
                  />
                </div>
              )}

              <div>
                <label htmlFor="login-email" className="block text-xs text-[#94A3B8] mb-1.5">
                  E-mail
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#090B0E] border border-[#1E2430] text-sm text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#F7931A] transition-colors"
                />
              </div>

              <div>
                <label htmlFor="login-pass" className="block text-xs text-[#94A3B8] mb-1.5">
                  {needsSetup ? 'Criar senha (mín. 6 caracteres)' : 'Senha'}
                </label>
                <input
                  id="login-pass"
                  type="password"
                  required
                  minLength={needsSetup ? 6 : 1}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#090B0E] border border-[#1E2430] text-sm text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#F7931A] transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 px-4 rounded-lg bg-[#F7931A] text-[#090B0E] text-sm font-semibold hover:bg-[#FF9F2E] disabled:opacity-60 transition-all flex items-center justify-center gap-2 neon-amber-btn"
              >
                {busy
                  ? needsSetup
                    ? 'Configurando...'
                    : 'Entrando...'
                  : needsSetup
                  ? 'Salvar e entrar no Painel'
                  : 'Entrar'}
                {!busy && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {errorMsg && (
              <div className="text-xs text-[#F59E0B] bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg px-3.5 py-2.5 leading-relaxed">
                {errorMsg}
              </div>
            )}

            <div className="pt-3 border-t border-[#1E2430] text-center">
              <a
                href="https://discipulodesatoshi.com.br/mestre/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] hover:text-[#F7931A] transition-colors"
              >
                Ainda não é aluno? Conheça o Mestre do Bitcoin
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl w-full mx-auto text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2 relative z-10">
        <span>Mestre do Bitcoin · Discípulo de Satoshi</span>
        <span>Ferramentas educativas · Sem custódia</span>
      </div>
    </div>
  );
};
