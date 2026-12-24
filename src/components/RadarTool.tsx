import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Copy, RefreshCw, ShieldCheck, Zap, Landmark } from 'lucide-react';
import type { ExchangeConfig, MarketData, UnitMode, WithdrawDestination } from '../types';
import {
  SATS_PER_BTC,
  formatBrl,
  formatPct,
  formatSats,
  formatUnit,
  safeExternalUrl,
} from '../utils/formatters';
import { ExchangeLogo } from './ExchangeLogo';

interface RadarToolProps {
  market: MarketData | null;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  exchanges: ExchangeConfig[];
  unit: UnitMode;
}

const PRESET_AMOUNTS = [100, 500, 1000, 5000];

interface RankedExchange {
  exchange: ExchangeConfig;
  unitPriceBrl: number;
  effectivePriceBrl: number;
  buyFeePct: number;
  withdrawFeeBrl: number;
  totalFeeBrl: number;
  totalFeePct: number;
  netBtc: number;
  netSats: number;
  tickerSource: string;
  usedFallbackSpot: boolean;
  lightningUnavailable: boolean;
}

export const RadarTool: React.FC<RadarToolProps> = ({
  market,
  loading,
  refreshing,
  onRefresh,
  exchanges,
  unit,
}) => {
  const [amountInput, setAmountInput] = useState<string>('1000');
  const [destination, setDestination] = useState<WithdrawDestination>('onchain');
  const [copied, setCopied] = useState(false);

  const amountBrl = useMemo(() => {
    const cleaned = amountInput.replace(/[^\d.,]/g, '').replace(',', '.');
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : 1000;
  }, [amountInput]);

  const ranked = useMemo<RankedExchange[]>(() => {
    if (!market) return [];
    const active = exchanges.filter((e) => e.active);

    const rows: RankedExchange[] = active.map((exchange) => {
      const ticker = market.tickers[exchange.tickerKey];
      const spotFallback = market.spotBrl ?? 0;
      const rawPrice = ticker?.ask ?? ticker?.last ?? spotFallback;
      const usedFallbackSpot = !(ticker?.ask || ticker?.last);

      // Buy cost includes spread estimate + taker fee
      const buyFeePct = exchange.takerFeePct + exchange.spreadEstimatePct;
      const priceWithSpread = rawPrice * (1 + exchange.spreadEstimatePct / 100);
      const amountAfterTradeFee = amountBrl * (1 - exchange.takerFeePct / 100);
      const grossBtc = priceWithSpread > 0 ? amountAfterTradeFee / priceWithSpread : 0;

      let withdrawBtc = 0;
      let withdrawFeeBrl = 0;
      let lightningUnavailable = false;

      if (destination === 'onchain') {
        withdrawBtc = exchange.withdrawFeeBtc + (priceWithSpread > 0 ? exchange.withdrawFeeBrlFixed / priceWithSpread : 0);
        withdrawFeeBrl = withdrawBtc * priceWithSpread;
      } else if (destination === 'lightning') {
        if (exchange.supportsLightning) {
          withdrawBtc = exchange.lightningFeeSats / SATS_PER_BTC;
          withdrawFeeBrl = withdrawBtc * priceWithSpread;
        } else {
          lightningUnavailable = true;
          withdrawBtc = exchange.withdrawFeeBtc + (priceWithSpread > 0 ? exchange.withdrawFeeBrlFixed / priceWithSpread : 0);
          withdrawFeeBrl = withdrawBtc * priceWithSpread;
        }
      }

      const netBtc = Math.max(0, grossBtc - withdrawBtc);
      const netSats = Math.round(netBtc * SATS_PER_BTC);
      const effectivePriceBrl = netBtc > 0 ? amountBrl / netBtc : 0;
      const marketRefValueBrl = netBtc * (market.spotBrl || rawPrice);
      const totalFeeBrl = Math.max(0, amountBrl - (marketRefValueBrl > 0 ? netBtc * rawPrice : 0));
      const totalFeePct = amountBrl > 0 ? ((amountBrl - netBtc * rawPrice) / amountBrl) * 100 : 0;

      return {
        exchange,
        unitPriceBrl: rawPrice,
        effectivePriceBrl,
        buyFeePct,
        withdrawFeeBrl,
        totalFeeBrl: Math.max(0, amountBrl * (buyFeePct / 100) + withdrawFeeBrl),
        totalFeePct: Math.max(0, totalFeePct),
        netBtc,
        netSats,
        tickerSource: usedFallbackSpot ? 'Ref. Spot' : ticker?.source || 'API',
        usedFallbackSpot,
        lightningUnavailable,
      };
    });

    // If user picked Lightning, prioritize exchanges that actually support Lightning, then sort by net sats
    return rows.sort((a, b) => {
      if (destination === 'lightning' && a.lightningUnavailable !== b.lightningUnavailable) {
        return a.lightningUnavailable ? 1 : -1;
      }
      return b.netSats - a.netSats;
    });
  }, [market, exchanges, amountBrl, destination]);

  const best = ranked[0] ?? null;
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : null;
  const satsSavings = best && worst ? Math.max(0, best.netSats - worst.netSats) : 0;

  const destLabel =
    destination === 'exchange'
      ? 'Deixar na corretora'
      : destination === 'onchain'
      ? 'Auto Custódia (On-Chain)'
      : 'Saque Lightning';

  const handleCopySummary = async () => {
    if (!best || !market) return;
    const dateStr = new Date(market.fetchedAt).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    const text = [
      `Mestre do Bitcoin — Radar das Corretora$ (${dateStr})`,
      `Aporte simulado: ${formatBrl(amountBrl)} · Destino: ${destLabel}`,
      `#1 Melhor opção: ${best.exchange.name}`,
      `Líquido estimado: ${formatUnit(best.netSats, unit)}`,
      `Preço efetivo: ${formatBrl(best.effectivePriceBrl, 0)}/BTC · Taxa total: ${formatPct(best.totalFeePct, 2)}`,
      satsSavings > 0 ? `Economia vs último lugar: +${formatUnit(satsSavings, unit)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC]">
            Radar das Corretora$
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Compare onde seu Real compra mais Bitcoin líquido hoje, já com taxas e saque.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => void handleCopySummary()}
            disabled={!best}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1E2430] bg-[#11141B] text-xs font-medium text-[#F8FAFC] hover:border-[#2D3648] disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5 text-[#94A3B8]" />}
            {copied ? 'Resumo copiado' : 'Copiar resumo'}
          </button>
          <button
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1E2430] bg-[#11141B] text-xs font-medium text-[#F8FAFC] hover:border-[#F7931A]/50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#F7931A] ${refreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="glass-panel border border-[#1E2430] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2.5 flex-1">
          <label htmlFor="radar-amount" className="block text-xs font-medium text-[#94A3B8]">
            Quanto você quer aportar (R$)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px] max-w-[220px]">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-[#94A3B8]">
                R$
              </span>
              <input
                id="radar-amount"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="1000"
                className="w-full pl-10 pr-3 py-2.5 rounded-lg bg-[#090B0E] border border-[#1E2430] text-[#F8FAFC] font-mono tabular-nums text-base focus:outline-none focus:border-[#F7931A] transition-colors"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_AMOUNTS.map((val) => {
                const isActive = Math.round(amountBrl) === val;
                return (
                  <button
                    key={val}
                    onClick={() => setAmountInput(String(val))}
                    className={`px-3 py-2 rounded-lg text-xs font-mono tabular-nums font-medium transition-colors whitespace-nowrap ${
                      isActive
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

        <div className="space-y-2.5 shrink-0">
          <span className="block text-xs font-medium text-[#94A3B8]">Destino dos satoshis</span>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-lg bg-[#090B0E] border border-[#1E2430]">
            {(
              [
                { id: 'exchange', label: 'Corretora', Icon: Landmark },
                { id: 'onchain', label: 'On-Chain', Icon: ShieldCheck },
                { id: 'lightning', label: 'Lightning', Icon: Zap },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = destination === id;
              return (
                <button
                  key={id}
                  onClick={() => setDestination(id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap flex-1 sm:flex-initial ${
                    active
                      ? 'bg-[#161A23] text-[#F8FAFC] border border-[#2D3648]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC] border border-transparent'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#F7931A]' : ''}`} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && !market && (
        <div className="space-y-4">
          <div className="h-36 rounded-xl bg-[#11141B] border border-[#1E2430] animate-pulse" />
          <div className="h-72 rounded-xl bg-[#11141B] border border-[#1E2430] animate-pulse" />
        </div>
      )}

      {/* #1 Winner Card */}
      {best && (
        <div className="glass-panel border rounded-xl p-5 sm:p-6 neon-amber-border">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-[#F7931A] font-medium neon-amber-text">
                <span>#1 Melhor opção agora</span>
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span className="text-[#94A3B8] font-normal">{best.exchange.depositMethod}</span>
                {destination === 'lightning' && best.exchange.supportsLightning && (
                  <>
                    <span aria-hidden="true" className="text-[#475569]">·</span>
                    <span className="text-[#10B981] font-normal neon-emerald-text">Lightning disponível</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-3.5 flex-wrap">
                <ExchangeLogo tickerKey={best.exchange.tickerKey} name={best.exchange.name} size={42} />
                <div className="flex items-baseline gap-3 flex-wrap">
                  <h2 className="text-2xl sm:text-3xl font-semibold text-[#F8FAFC]">
                    {best.exchange.name}
                  </h2>
                  {satsSavings > 0 && (
                    <span className="text-sm font-mono tabular-nums text-[#10B981] neon-emerald-text">
                      +{formatUnit(satsSavings, unit)} de economia vs último lugar
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#94A3B8] max-w-xl">{best.exchange.notes}</p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-5 shrink-0">
              <div className="sm:text-right">
                <div className="text-xs text-[#94A3B8]">Você recebe líquido</div>
                <div className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-[#F8FAFC] mt-0.5">
                  {formatUnit(best.netSats, unit)}
                </div>
                <div className="text-xs font-mono tabular-nums text-[#94A3B8] mt-1">
                  Preço efetivo {formatBrl(best.effectivePriceBrl, 0)} · Taxa {formatPct(best.totalFeePct, 2)}
                </div>
              </div>

              {safeExternalUrl(best.exchange.signupUrl) && (
                <a
                  href={safeExternalUrl(best.exchange.signupUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#F7931A] text-[#090B0E] text-sm font-semibold hover:bg-[#FF9F2E] transition-all whitespace-nowrap neon-amber-btn"
                >
                  Acessar
                  <ArrowUpRight className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Comparison Table */}
      {ranked.length > 0 && (
        <div className="glass-panel border border-[#1E2430] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#1E2430] flex items-center justify-between gap-4">
            <h3 className="text-sm font-medium text-[#F8FAFC]">
              Ranking completo ({ranked.length} corretoras)
            </h3>
            <span className="text-xs text-[#94A3B8] whitespace-nowrap">
              Ordenado por maior saldo líquido
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E2430] text-[11px] text-[#94A3B8]">
                  <th className="py-3 pl-5 pr-3 font-medium">Pos.</th>
                  <th className="py-3 px-3 font-medium">Corretora</th>
                  <th className="py-3 px-3 font-medium text-right">Preço efetivo</th>
                  <th className="py-3 px-3 font-medium text-right">Taxa estimada</th>
                  <th className="py-3 px-3 font-medium text-right">Líquido recebido</th>
                  <th className="py-3 px-3 font-medium text-right hidden md:table-cell">Diferença</th>
                  <th className="py-3 pl-3 pr-5 font-medium text-right">Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2430]">
                {ranked.map((row, idx) => {
                  const diffSats = best ? row.netSats - best.netSats : 0;
                  const link = safeExternalUrl(row.exchange.signupUrl);
                  return (
                    <tr
                      key={row.exchange.id}
                      className={`hover:bg-[#161A23]/60 transition-colors ${
                        idx === 0 ? 'bg-[#F7931A]/[0.04]' : ''
                      }`}
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono tabular-nums text-xs text-[#94A3B8]">
                        {idx === 0 ? (
                          <span className="text-[#F7931A] font-semibold">#1</span>
                        ) : (
                          `#${idx + 1}`
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-3">
                          <ExchangeLogo tickerKey={row.exchange.tickerKey} name={row.exchange.name} size={32} />
                          <div>
                            <div className="font-medium text-sm text-[#F8FAFC]">
                              {row.exchange.name}
                            </div>
                            <div className="text-xs text-[#94A3B8] mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span>{row.exchange.depositMethod}</span>
                              {row.exchange.supportsLightning && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#10B981]">Lightning</span>
                                </>
                              )}
                              {row.lightningUnavailable && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#F59E0B]">Apenas on-chain</span>
                                </>
                              )}
                              {row.usedFallbackSpot && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Spot ref.</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-sm text-[#F8FAFC] whitespace-nowrap">
                        {formatBrl(row.effectivePriceBrl, 0)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <div className="text-[#F8FAFC]">{formatBrl(row.totalFeeBrl, 2)}</div>
                        <div className="text-[#94A3B8] mt-0.5">{formatPct(row.totalFeePct, 2)}</div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-sm font-semibold text-[#F8FAFC] whitespace-nowrap">
                        {formatUnit(row.netSats, unit)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs hidden md:table-cell whitespace-nowrap">
                        {idx === 0 ? (
                          <span className="text-[#10B981]">Líder</span>
                        ) : (
                          <span className="text-[#94A3B8]">{formatSats(diffSats)}</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right">
                        {link ? (
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#94A3B8] hover:text-[#F7931A] transition-colors whitespace-nowrap"
                          >
                            Abrir
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        ) : (
                          <span className="text-xs text-[#475569]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && ranked.length === 0 && (
        <div className="bg-[#11141B] border border-[#1E2430] rounded-xl p-10 text-center">
          <p className="text-sm text-[#94A3B8]">
            Nenhuma corretora ativa ou cotação disponível no momento. Tente atualizar em alguns segundos.
          </p>
        </div>
      )}
    </div>
  );
};
