export type ToolTab = 'radar' | 'p2p' | 'dca' | 'admin';
export type UnitMode = 'sats' | 'btc';
export type WithdrawDestination = 'exchange' | 'onchain' | 'lightning';
export type TickerKey = 'binance' | 'mercadobitcoin' | 'foxbit' | 'bitso' | 'novadax' | 'coingecko';

export interface TickerReading {
  key: string;
  name: string;
  bid: number | null;
  ask: number | null;
  last: number | null;
  source: string;
  updatedAt: string;
}

export interface ProviderDiagnostic {
  id: string;
  label: string;
  status: 'ok' | 'fallback' | 'error';
  latencyMs: number;
  lastError: string | null;
  lastSuccessAt: string | null;
}

export interface DcaDailyPoint {
  date: string;
  priceUsd: number;
  mayer: number;
  rsi14: number;
  drawdownPct: number;
  fearGreed: number;
}

export interface MarketData {
  fetchedAt: string;
  cacheExpiresAt: string;
  fromCache: boolean;
  spotBrl: number | null;
  spotUsd: number | null;
  change24hPct: number | null;
  athUsd: number | null;
  athBrl: number | null;
  tickers: Record<string, TickerReading>;
  indicators: {
    mayerMultiple: number | null;
    mm200Usd: number | null;
    rsi14: number | null;
    athDrawdownPct: number | null;
    fearGreedValue: number | null;
    fearGreedLabel: string | null;
    historySource: string;
    candlesCount: number;
  };
  history7d: DcaDailyPoint[];
  diagnostics: ProviderDiagnostic[];
}

export interface ExchangeConfig {
  id: string;
  name: string;
  tickerKey: TickerKey;
  makerFeePct: number;
  takerFeePct: number;
  spreadEstimatePct: number;
  withdrawFeeBtc: number;
  withdrawFeeBrlFixed: number;
  supportsLightning: boolean;
  lightningFeeSats: number;
  depositMethod: string;
  signupUrl: string;
  notes: string;
  active: boolean;
  order: number;
}

export interface P2PPlatform {
  id: string;
  name: string;
  profileTag: string;
  privacyLevel: number;
  spreadPct: number;
  complexity: 'Fácil' | 'Médio' | 'Avançado';
  acceptsPix: boolean;
  noKyc: boolean;
  beginnerFriendly: boolean;
  paymentMethods: string[];
  steps: string[];
  officialUrl: string;
  active: boolean;
  order: number;
}

export interface DcaConfig {
  weightMayer: number;
  weightRsi: number;
  weightDrawdown: number;
  weightFearGreed: number;
  zone1Label: string;
  zone1Mult: number;
  zone2Label: string;
  zone2Mult: number;
  zone3Label: string;
  zone3Mult: number;
  zone4Label: string;
  zone4Mult: number;
  zone4MultMax: number;
  weeklyMessage: string;
  weeklyMessageAuthor: string;
}

export interface AuthorizedUser {
  id: string;
  email: string;
  name?: string;
  status: 'active' | 'expired';
  planType: 'annual' | 'lifetime';
  expiresAt: string;
  source: 'manual' | 'hotmart' | 'kiwify' | 'greenn';
}

export interface WebhookEventRecord {
  id: string;
  receivedAt: string;
  platform: 'hotmart' | 'kiwify' | 'greenn' | 'unknown';
  action: 'grant' | 'revoke' | 'ignored';
  email: string;
  name: string;
  planType: 'annual' | 'lifetime';
  rawEvent: string;
  synced: boolean;
}
