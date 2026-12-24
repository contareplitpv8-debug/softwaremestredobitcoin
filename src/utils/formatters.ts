import type { UnitMode } from '../types';

export const SATS_PER_BTC = 100_000_000;

export function formatBrl(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatUsd(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatSats(sats: number | null | undefined): string {
  if (sats == null || !Number.isFinite(sats)) return '—';
  return `${Math.round(sats).toLocaleString('pt-BR')} sats`;
}

export function formatBtc(btc: number | null | undefined, decimals = 8): string {
  if (btc == null || !Number.isFinite(btc)) return '—';
  return `${btc.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} BTC`;
}

export function formatUnit(sats: number | null | undefined, unit: UnitMode): string {
  if (sats == null || !Number.isFinite(sats)) return '—';
  if (unit === 'sats') return formatSats(sats);
  return formatBtc(sats / SATS_PER_BTC, 6);
}

export function formatPct(value: number | null | undefined, digits = 2, showSign = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = showSign && value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

export function formatTimeHHMM(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function safeExternalUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return '';
  } catch {
    return '';
  }
}
