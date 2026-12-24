import React, { useMemo, useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import type { DcaConfig, MarketData, UnitMode } from '../types';
import { computeDcaScore, computeHistoryScores } from '../utils/dcaMath';
import {
  SATS_PER_BTC,
  formatBrl,
  formatPct,
  formatShortDate,
  formatUnit,
  formatUsd,
} from '../utils/formatters';

interface DcaTurboToolProps {
  market: MarketData | null;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  config: DcaConfig;
  unit: UnitMode;
}

export const DcaTurboTool: React.FC<DcaTurboToolProps> = ({
  market,
  loading,
  refreshing,
  onRefresh,
  config,
  unit,
}) => {
  const [baseAmountInput, setBaseAmountInput] = useState<string>('500');
  const [copied, setCopied] = useState(false);

  const baseAmount = useMemo(() => {
    const cleaned = baseAmountInput.replace(/[^\d.,]/g, '').replace(',', '.');
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : 500;
  }, [baseAmountInput]);

  const indicators = market?.indicators;
  const spotBrl = market?.spotBrl ?? null;

  const breakdown = useMemo(() => {
    return computeDcaScore(
      indicators?.mayerMultiple ?? null,
      indicators?.rsi14 ?? null,
      indicators?.athDrawdownPct ?? null,
      indicators?.fearGreedValue ?? null,
      config
    );
  }, [indicators, config]);

  const historyScores = useMemo(() => {
    if (!market?.history7d?.length) return [];
    return computeHistoryScores(market.history7d, config);
  }, [market, config]);

  const suggestedBrl = baseAmount * breakdown.multiplier;
  const suggestedSats =
    spotBrl && spotBrl > 0 ? Math.round((suggestedBrl / spotBrl) * SATS_PER_BTC) : null;

  const handleCopySummary = async () => {
    if (!market) return;
    const text = [
      `Mestre do Bitcoin — DCA Turbo`,
      `Nota hoje: ${breakdown.totalScore} / 100 (${breakdown.zoneLabel})`,
      `Multiplicador sugerido: ${breakdown.multiplierText}`,
      `Meu aporte base: ${formatBrl(baseAmount)} -> Aporte hoje: ${formatBrl(suggestedBrl)} (${formatUnit(suggestedSats, unit)})`,
      `Indicadores reais:`,
      `- Mayer Multiple: ${indicators?.mayerMultiple?.toFixed(2) ?? '—'}`,
      `- RSI (14d): ${indicators?.rsi14?.toFixed(1) ?? '—'}`,
      `- Queda do ATH: ${formatPct(indicators?.athDrawdownPct, 1)}`,
      `- Fear & Greed: ${indicators?.fearGreedValue ?? '—'} (${indicators?.fearGreedLabel ?? '—'})`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  // Arc math for minimalist semicircle gauge
  const radius = 84;
  const circumference = Math.PI * radius;
  const progress = Math.max(0, Math.min(100, breakdown.totalScore)) / 100;
  const dashOffset = circumference * (1 - progress);

  const delta7d =
    historyScores.length >= 2
      ? historyScores[historyScores.length - 1].score - historyScores[0].score
      : null;

  const indicatorCards = [
    {
      label: 'Mayer Multiple',
      value: indicators?.mayerMultiple != null ? indicators.mayerMultiple.toFixed(2).replace('.', ',') : '—',
      sub: indicators?.mm200Usd != null ? `MM200: ${formatUsd(indicators.mm200Usd, 0)}` : 'Preço / MM200',
      meaning:
        indicators?.mayerMultiple == null
          ? 'Aguardando série histórica.'
          : indicators.mayerMultiple < 1
          ? 'Bitcoin negociando abaixo da média de 200 dias (zona de desconto).'
          : indicators.mayerMultiple < 1.4
          ? 'Preço em faixa saudável próxima à média de longo prazo.'
          : 'Preço esticado acima da média de 200 dias; cautela no ritmo.',
      score: breakdown.components.mayerScore,
      weight: breakdown.components.mayerWeightNorm,
    },
    {
      label: 'RSI (14 dias)',
      value: indicators?.rsi14 != null ? indicators.rsi14.toFixed(1).replace('.', ',') : '—',
      sub: 'Força relativa diária',
      meaning:
        indicators?.rsi14 == null
          ? 'Calculando sobre fechamentos reais.'
          : indicators.rsi14 < 35
          ? 'Pressão vendedora exagerada (sobrevenda clássica).'
          : indicators.rsi14 > 65
          ? 'Mercado acelerado no curto prazo (sobrecompra).'
          : 'Ritmo equilibrado entre compradores e vendedores.',
      score: breakdown.components.rsiScore,
      weight: breakdown.components.rsiWeightNorm,
    },
    {
      label: 'Distância da Máxima (ATH)',
      value: formatPct(indicators?.athDrawdownPct, 1),
      sub: market?.athUsd != null ? `ATH: ${formatUsd(market.athUsd, 0)}` : 'Drawdown global',
      meaning:
        indicators?.athDrawdownPct == null
          ? 'Buscando máxima histórica real.'
          : Math.abs(indicators.athDrawdownPct) >= 35
          ? 'Desconto expressivo em relação ao topo histórico.'
          : Math.abs(indicators.athDrawdownPct) >= 15
          ? 'Correção intermediária frente à máxima histórica.'
          : 'Bitcoin operando perto do topo histórico.',
      score: breakdown.components.drawdownScore,
      weight: breakdown.components.drawdownWeightNorm,
    },
    {
      label: 'Índice Fear & Greed',
      value: indicators?.fearGreedValue != null ? `${indicators.fearGreedValue}` : '—',
      sub: indicators?.fearGreedLabel || 'Sentimento global',
      meaning:
        indicators?.fearGreedValue == null
          ? 'Consultando Alternative.me.'
          : indicators.fearGreedValue <= 30
          ? 'Medo no mercado costuma favorecer quem acumula com disciplina.'
          : indicators.fearGreedValue >= 70
          ? 'Euforia elevada pede aportes menores e foco no longo prazo.'
          : 'Sentimento moderado sem extremos emocionais.',
      score: breakdown.components.fearGreedScore,
      weight: breakdown.components.fearGreedWeightNorm,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Title Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC]">
            DCA Turbo
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Termômetro objetivo de acúmulo baseado em 4 indicadores reais de mercado.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => void handleCopySummary()}
            disabled={!market}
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

      {loading && !market ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-72 rounded-xl bg-[#11141B] border border-[#1E2430] animate-pulse" />
          <div className="h-72 rounded-xl bg-[#11141B] border border-[#1E2430] animate-pulse" />
        </div>
      ) : (
        <>
          {/* Main Split: Gauge + Calculator */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            {/* Minimalist Arc Gauge */}
            <div className="glass-panel border border-[#1E2430] rounded-xl p-6 flex flex-col items-center justify-between text-center">
              <div className="text-xs text-[#94A3B8]">
                Nota DCA Turbo · quanto maior, melhor o desconto
              </div>

              <div className="relative w-full max-w-[260px] mt-4">
                <svg viewBox="0 0 220 128" className="w-full overflow-visible" aria-label={`Nota DCA ${breakdown.totalScore} de 100`}>
                  <path
                    d="M 26 108 A 84 84 0 0 1 194 108"
                    fill="none"
                    stroke="#1E2430"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 26 108 A 84 84 0 0 1 194 108"
                    fill="none"
                    stroke={breakdown.zoneColor}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    style={{
                      transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)',
                      filter: `drop-shadow(0 0 10px ${breakdown.zoneColor}99)`,
                    }}
                  />
                </svg>
                <div className="absolute inset-x-0 bottom-2 flex flex-col items-center">
                  <div className="font-mono tabular-nums text-5xl font-semibold text-[#F8FAFC] leading-none">
                    {breakdown.totalScore}
                  </div>
                  <div className="text-xs font-mono text-[#94A3B8] mt-1">de 100 pontos</div>
                </div>
              </div>

              <div className="mt-5 space-y-1">
                <div
                  className="text-base font-semibold"
                  style={{ color: breakdown.zoneColor }}
                >
                  {breakdown.zoneLabel}
                </div>
                <div className="text-xs text-[#94A3B8]">
                  Multiplicador sugerido:{' '}
                  <span className="font-mono tabular-nums text-[#F8FAFC] font-medium">
                    {breakdown.multiplierText}
                  </span>
                </div>
              </div>
            </div>

            {/* Instant Contribution Calculator */}
            <div className="glass-panel border border-[#1E2430] rounded-xl p-6 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <h2 className="text-base font-semibold text-[#F8FAFC]">
                  Calculadora instantânea de aporte
                </h2>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  Informe quanto você costuma investir por semana ou mês. O cálculo aplica o multiplicador real do termômetro hoje.
                </p>

                <div className="pt-1">
                  <label htmlFor="dca-base" className="block text-xs text-[#94A3B8] mb-2">
                    Seu aporte padrão (R$)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-[#94A3B8]">
                      R$
                    </span>
                    <input
                      id="dca-base"
                      type="text"
                      inputMode="decimal"
                      value={baseAmountInput}
                      onChange={(e) => setBaseAmountInput(e.target.value)}
                      className="w-full pl-11 pr-4 py-3 rounded-lg bg-[#090B0E] border border-[#1E2430] text-[#F8FAFC] font-mono tabular-nums text-lg focus:outline-none focus:border-[#F7931A] transition-colors"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#1E2430] space-y-2">
                <div className="text-xs text-[#94A3B8]">
                  Aporte sugerido hoje ({breakdown.multiplier.toFixed(2).replace('.', ',')}x)
                </div>
                <div className="text-3xl sm:text-4xl font-mono tabular-nums font-semibold text-[#F8FAFC]">
                  {formatBrl(suggestedBrl, 2)}
                </div>
                <div className="text-sm font-mono tabular-nums text-[#10B981] neon-emerald-text">
                  ≈ {formatUnit(suggestedSats, unit)} na cotação atual
                </div>
              </div>
            </div>
          </div>

          {/* 7-Day DCA Score Micro-Bars */}
          {historyScores.length > 0 && (
            <div className="glass-panel border border-[#1E2430] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-1 shrink-0">
                <h3 className="text-sm font-medium text-[#F8FAFC]">
                  Histórico dos últimos 7 dias da Nota DCA
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  {delta7d == null
                    ? 'Leitura real dos fechamentos diários.'
                    : delta7d > 2
                    ? `Oportunidade aumentando (+${delta7d} pts nos últimos 7 dias).`
                    : delta7d < -2
                    ? `Mercado esfriando o desconto (${delta7d} pts nos últimos 7 dias).`
                    : 'Cenário estável nos últimos 7 dias.'}
                </p>
              </div>

              <div className="flex items-end gap-2.5 h-16 sm:justify-end flex-1">
                {historyScores.map((item, idx) => {
                  const isToday = idx === historyScores.length - 1;
                  const heightPct = Math.max(16, item.score);
                  const barColor =
                    item.score >= 76
                      ? '#10B981'
                      : item.score >= 51
                      ? '#F7931A'
                      : item.score >= 26
                      ? '#64748B'
                      : '#F59E0B';
                  return (
                    <div
                      key={item.date}
                      className="flex flex-col items-center gap-1.5 flex-1 max-w-[44px]"
                      title={`${formatShortDate(item.date)}: ${item.score} / 100`}
                    >
                      <span className="text-[10px] font-mono tabular-nums text-[#94A3B8]">
                        {item.score}
                      </span>
                      <div className="w-full h-9 bg-[#090B0E] rounded-sm flex items-end overflow-hidden border border-[#1E2430]">
                        <div
                          className="w-full rounded-sm transition-all duration-300"
                          style={{
                            height: `${heightPct}%`,
                            backgroundColor: isToday ? barColor : `${barColor}88`,
                          }}
                        />
                      </div>
                      <span className={`text-[10px] font-mono tabular-nums ${isToday ? 'text-[#F8FAFC] font-medium' : 'text-[#64748B]'}`}>
                        {isToday ? 'Hoje' : formatShortDate(item.date)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4 Indicator Micro-Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {indicatorCards.map((card) => (
              <div
                key={card.label}
                className="glass-panel border border-[#1E2430] rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
                    <span>{card.label}</span>
                    <span className="font-mono tabular-nums">peso {card.weight}%</span>
                  </div>
                  <div className="text-2xl font-mono tabular-nums font-semibold text-[#F8FAFC]">
                    {card.value}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
                    {card.sub}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#1E2430]">
                  <p className="text-xs text-[#94A3B8] leading-relaxed">{card.meaning}</p>
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-[#94A3B8]">Sub-nota</span>
                    <span className="text-[#F8FAFC]">{card.score} / 100</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {indicators?.historySource && (
            <div className="text-[11px] text-[#64748B]">
              Fonte histórica: {indicators.historySource} · {indicators.candlesCount} fechamentos diários reais.
            </div>
          )}
        </>
      )}
    </div>
  );
};
