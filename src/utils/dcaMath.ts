import type { DcaConfig, DcaDailyPoint } from '../types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function scoreMayer(mayer: number | null): number {
  if (mayer == null || !Number.isFinite(mayer)) return 50;
  // <= 0.70 -> 100 | 1.00 -> 60 | 1.40 -> 35 | >= 2.20 -> 0
  if (mayer <= 0.7) return 100;
  if (mayer <= 1.0) return 100 - ((mayer - 0.7) / 0.3) * 40;
  if (mayer <= 1.4) return 60 - ((mayer - 1.0) / 0.4) * 25;
  if (mayer <= 2.2) return 35 - ((mayer - 1.4) / 0.8) * 35;
  return 0;
}

export function scoreRsi(rsi: number | null): number {
  if (rsi == null || !Number.isFinite(rsi)) return 50;
  // <= 28 -> 100 | 50 -> 56 | >= 78 -> 0
  return clamp(((78 - rsi) / 50) * 100, 0, 100);
}

export function scoreDrawdown(drawdownPct: number | null): number {
  if (drawdownPct == null || !Number.isFinite(drawdownPct)) return 50;
  const dd = Math.abs(Math.min(0, drawdownPct)); // positive % below ATH
  // 0% -> 10 | 15% -> 35 | 30% -> 60 | 50% -> 85 | >= 70% -> 100
  if (dd <= 15) return 10 + (dd / 15) * 25;
  if (dd <= 30) return 35 + ((dd - 15) / 15) * 25;
  if (dd <= 50) return 60 + ((dd - 30) / 20) * 25;
  if (dd <= 70) return 85 + ((dd - 50) / 20) * 15;
  return 100;
}

export function scoreFearGreed(fng: number | null): number {
  if (fng == null || !Number.isFinite(fng)) return 50;
  return clamp(100 - fng, 0, 100);
}

export interface DcaBreakdown {
  totalScore: number;
  zoneLabel: string;
  zoneIndex: 1 | 2 | 3 | 4;
  multiplier: number;
  multiplierText: string;
  zoneColor: string;
  components: {
    mayerScore: number;
    rsiScore: number;
    drawdownScore: number;
    fearGreedScore: number;
    mayerWeightNorm: number;
    rsiWeightNorm: number;
    drawdownWeightNorm: number;
    fearGreedWeightNorm: number;
  };
}

export function computeDcaScore(
  mayer: number | null,
  rsi: number | null,
  drawdownPct: number | null,
  fearGreed: number | null,
  config: DcaConfig
): DcaBreakdown {
  const mScore = Math.round(scoreMayer(mayer));
  const rScore = Math.round(scoreRsi(rsi));
  const dScore = Math.round(scoreDrawdown(drawdownPct));
  const fScore = Math.round(scoreFearGreed(fearGreed));

  const sumW =
    Math.max(0, config.weightMayer) +
    Math.max(0, config.weightRsi) +
    Math.max(0, config.weightDrawdown) +
    Math.max(0, config.weightFearGreed);

  const wM = sumW > 0 ? config.weightMayer / sumW : 0.35;
  const wR = sumW > 0 ? config.weightRsi / sumW : 0.25;
  const wD = sumW > 0 ? config.weightDrawdown / sumW : 0.25;
  const wF = sumW > 0 ? config.weightFearGreed / sumW : 0.15;

  const totalScore = Math.round(clamp(mScore * wM + rScore * wR + dScore * wD + fScore * wF, 0, 100));

  let zoneIndex: 1 | 2 | 3 | 4 = 2;
  let zoneLabel = config.zone2Label;
  let multiplier = config.zone2Mult;
  let multiplierText = `${config.zone2Mult.toFixed(1).replace('.', ',')}x`;
  let zoneColor = '#94A3B8';

  if (totalScore <= 25) {
    zoneIndex = 1;
    zoneLabel = config.zone1Label;
    multiplier = config.zone1Mult;
    multiplierText = `${config.zone1Mult.toFixed(1).replace('.', ',')}x`;
    zoneColor = '#F59E0B';
  } else if (totalScore <= 50) {
    zoneIndex = 2;
    zoneLabel = config.zone2Label;
    multiplier = config.zone2Mult;
    multiplierText = `${config.zone2Mult.toFixed(1).replace('.', ',')}x`;
    zoneColor = '#94A3B8';
  } else if (totalScore <= 75) {
    zoneIndex = 3;
    zoneLabel = config.zone3Label;
    multiplier = config.zone3Mult;
    multiplierText = `${config.zone3Mult.toFixed(1).replace('.', ',')}x`;
    zoneColor = '#F7931A';
  } else {
    zoneIndex = 4;
    zoneLabel = config.zone4Label;
    // Scale smoothly between zone4Mult and zone4MultMax across scores 76..100
    const ratio = (totalScore - 76) / 24;
    multiplier = Number((config.zone4Mult + ratio * Math.max(0, config.zone4MultMax - config.zone4Mult)).toFixed(2));
    multiplierText = `${config.zone4Mult.toFixed(1).replace('.', ',')}x – ${config.zone4MultMax.toFixed(1).replace('.', ',')}x`;
    zoneColor = '#10B981';
  }

  return {
    totalScore,
    zoneLabel,
    zoneIndex,
    multiplier,
    multiplierText,
    zoneColor,
    components: {
      mayerScore: mScore,
      rsiScore: rScore,
      drawdownScore: dScore,
      fearGreedScore: fScore,
      mayerWeightNorm: Math.round(wM * 100),
      rsiWeightNorm: Math.round(wR * 100),
      drawdownWeightNorm: Math.round(wD * 100),
      fearGreedWeightNorm: Math.round(wF * 100),
    },
  };
}

export function computeHistoryScores(
  history7d: DcaDailyPoint[],
  config: DcaConfig
): { date: string; score: number; priceUsd: number }[] {
  return history7d.map((pt) => {
    const res = computeDcaScore(pt.mayer, pt.rsi14, pt.drawdownPct, pt.fearGreed, config);
    return {
      date: pt.date,
      score: res.totalScore,
      priceUsd: pt.priceUsd,
    };
  });
}
