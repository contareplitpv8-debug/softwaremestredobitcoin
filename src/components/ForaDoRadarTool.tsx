import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, Shield } from 'lucide-react';
import type { MarketData, P2PPlatform, UnitMode } from '../types';
import { SATS_PER_BTC, formatBrl, formatPct, formatUnit, safeExternalUrl } from '../utils/formatters';
import { P2PLogo } from './ExchangeLogo';

interface ForaDoRadarToolProps {
  market: MarketData | null;
  platforms: P2PPlatform[];
  unit: UnitMode;
}

type P2PFilter = 'all' | 'max_privacy' | 'beginner' | 'pix' | 'no_kyc';

const PRESET_AMOUNTS = [100, 500, 2000];

const FILTERS: { id: P2PFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'max_privacy', label: 'Privacidade máxima' },
  { id: 'beginner', label: 'Para iniciantes' },
  { id: 'pix', label: 'Aceita Pix' },
  { id: 'no_kyc', label: 'Sem KYC' },
];

export const ForaDoRadarTool: React.FC<ForaDoRadarToolProps> = ({
  market,
  platforms,
  unit,
}) => {
  const [amountInput, setAmountInput] = useState<string>('500');
  const [filter, setFilter] = useState<P2PFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const amountBrl = useMemo(() => {
    const cleaned = amountInput.replace(/[^\d.,]/g, '').replace(',', '.');
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : 500;
  }, [amountInput]);

  const spotBrl = market?.spotBrl ?? null;

  const filtered = useMemo(() => {
    return platforms
      .filter((p) => p.active)
      .filter((p) => {
        if (filter === 'max_privacy') return p.privacyLevel >= 5;
        if (filter === 'beginner') return p.beginnerFriendly;
        if (filter === 'pix') return p.acceptsPix;
        if (filter === 'no_kyc') return p.noKyc;
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }, [platforms, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC]">
            Fora do Radar
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Compare opções P2P com privacidade sobre o preço spot real BTC/BRL.
          </p>
        </div>
        {spotBrl && (
          <div className="text-xs text-[#94A3B8] font-mono tabular-nums shrink-0">
            Referência spot: <span className="text-[#F8FAFC]">{formatBrl(spotBrl, 0)}</span>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="glass-panel border border-[#1E2430] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <label htmlFor="p2p-amount" className="block text-xs font-medium text-[#94A3B8]">
            Valor desejado (R$)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-40">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-[#94A3B8]">
                R$
              </span>
              <input
                id="p2p-amount"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full pl-10 pr-3 py-2 rounded-lg bg-[#090B0E] border border-[#1E2430] text-[#F8FAFC] font-mono tabular-nums text-sm focus:outline-none focus:border-[#F7931A] transition-colors"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {PRESET_AMOUNTS.map((val) => {
                const active = Math.round(amountBrl) === val;
                return (
                  <button
                    key={val}
                    onClick={() => setAmountInput(String(val))}
                    className={`px-3 py-2 rounded-lg text-xs font-mono tabular-nums font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#F7931A] text-[#090B0E]'
                        : 'bg-[#090B0E] text-[#94A3B8] border border-[#1E2430] hover:text-[#F8FAFC]'
                    }`}
                  >
                    R$ {val.toLocaleString('pt-BR')}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-[#94A3B8]">Filtrar opções</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setFilter(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#161A23] text-[#F8FAFC] border border-[#F7931A]/60'
                      : 'bg-[#090B0E] text-[#94A3B8] border border-[#1E2430] hover:text-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Platform cards */}
      {filtered.length === 0 ? (
        <div className="bg-[#11141B] border border-[#1E2430] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-[#94A3B8]">
            Nenhuma plataforma encontrada para esse filtro.
          </p>
          <button
            onClick={() => setFilter('all')}
            className="px-4 py-2 rounded-lg bg-[#161A23] border border-[#1E2430] text-xs font-medium text-[#F8FAFC] hover:border-[#2D3648]"
          >
            Mostrar todas as opções
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {filtered.map((platform) => {
            const effectiveBtcPrice = spotBrl ? spotBrl * (1 + platform.spreadPct / 100) : null;
            const netSats =
              effectiveBtcPrice && effectiveBtcPrice > 0
                ? Math.round((amountBrl / effectiveBtcPrice) * SATS_PER_BTC)
                : null;
            const isExpanded = expandedId === platform.id;
            const link = safeExternalUrl(platform.officialUrl);

            return (
              <div
                key={platform.id}
                className="glass-panel border border-[#1E2430] rounded-xl p-5 space-y-4 hover:border-[#F7931A]/40 transition-all"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <P2PLogo id={platform.id} name={platform.name} size={36} />
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold text-[#F8FAFC] truncate">{platform.name}</h2>
                      <p className="text-xs text-[#94A3B8] mt-0.5 truncate">{platform.profileTag}</p>
                    </div>
                  </div>

                  {/* Privacy Shield Bars */}
                  <div className="text-right shrink-0">
                    <div className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8]">
                      <Shield className="w-3 h-3 text-[#10B981]" />
                      <span>Privacidade {platform.privacyLevel}/5</span>
                    </div>
                    <div className="flex items-center justify-end gap-1 mt-1.5" aria-hidden="true">
                      {[1, 2, 3, 4, 5].map((bar) => (
                        <span
                          key={bar}
                          className={`h-1.5 w-4 rounded-sm ${
                            bar <= platform.privacyLevel ? 'bg-[#10B981] neon-emerald-bar' : 'bg-[#1E2430]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Numbers strip */}
                <div className="grid grid-cols-2 gap-4 py-3 border-y border-[#1E2430]">
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Ágio / Spread típico</div>
                    <div className="text-base font-mono tabular-nums font-medium text-[#F7931A] mt-0.5">
                      {formatPct(platform.spreadPct, 1, true)}
                    </div>
                    {effectiveBtcPrice && (
                      <div className="text-[11px] font-mono tabular-nums text-[#94A3B8] mt-0.5">
                        {formatBrl(effectiveBtcPrice, 0)}/BTC
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[#94A3B8]">
                      Líquido para {formatBrl(amountBrl, 0)}
                    </div>
                    <div className="text-base font-mono tabular-nums font-semibold text-[#F8FAFC] mt-0.5">
                      {formatUnit(netSats, unit)}
                    </div>
                    <div className="text-[11px] text-[#94A3B8] mt-0.5">
                      Nível: {platform.complexity}
                    </div>
                  </div>
                </div>

                {/* Metadata row (unboxed text) */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                  <span>{platform.paymentMethods.join(' · ')}</span>
                  {platform.noKyc && (
                    <span className="text-[#10B981] font-medium">Sem KYC</span>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    onClick={() => setExpandedId(isExpanded ? null : platform.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F8FAFC] hover:text-[#F7931A] transition-colors"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-[#94A3B8]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#94A3B8]" />
                    )}
                    Ver passo a passo seguro e cuidados
                  </button>

                  {link && (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition-colors whitespace-nowrap"
                    >
                      Site
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-[#1E2430] space-y-2">
                    <ul className="space-y-2 text-xs text-[#94A3B8] leading-relaxed">
                      {platform.steps.map((step, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="font-mono text-[#F7931A] shrink-0 mt-0.5">
                            {i + 1}.
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
