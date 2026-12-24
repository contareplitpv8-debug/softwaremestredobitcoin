import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_DCA_CONFIG,
  DEFAULT_EXCHANGES,
  DEFAULT_P2P_PLATFORMS,
} from './src/data/defaults.ts';
import type { DcaConfig, ExchangeConfig, P2PPlatform } from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), '.data');
const MARKET_CACHE_FILE = path.join(DATA_DIR, 'market-cache.json');
const APP_STATE_FILE = path.join(DATA_DIR, 'app-state.json');
const CACHE_TTL_MS = 60_000;

const SESSION_SECRET = (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const ENV_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'atlasfxoperacional2026@gmail.com').trim().toLowerCase();
const ENV_ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();

interface StoredUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: 'admin' | 'student';
  status: 'active' | 'expired';
  planType: 'annual' | 'lifetime';
  expiresAt: string;
  source: 'manual' | 'hotmart' | 'kiwify' | 'greenn';
  updatedAt: string;
}

interface WebhookEventRecord {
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

interface AppState {
  adminClaimed: boolean;
  users: StoredUser[];
  exchanges: ExchangeConfig[];
  p2pPlatforms: P2PPlatform[];
  dcaConfig: DcaConfig;
  webhookEvents: WebhookEventRecord[];
}

interface TickerReading {
  key: string;
  name: string;
  bid: number | null;
  ask: number | null;
  last: number | null;
  source: string;
  updatedAt: string;
}

interface ProviderDiagnostic {
  id: string;
  label: string;
  status: 'ok' | 'fallback' | 'error';
  latencyMs: number;
  lastError: string | null;
  lastSuccessAt: string | null;
}

interface DcaDailyPoint {
  date: string;
  priceUsd: number;
  mayer: number;
  rsi14: number;
  drawdownPct: number;
  fearGreed: number;
}

interface MarketPayload {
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

interface SessionPayload {
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'student';
  planType: 'annual' | 'lifetime';
  expiresAt: string;
  exp: number;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Non-fatal persistence failure
  }
}

function defaultAppState(): AppState {
  return {
    adminClaimed: false,
    users: [],
    exchanges: DEFAULT_EXCHANGES.map((e) => ({ ...e })),
    p2pPlatforms: DEFAULT_P2P_PLATFORMS.map((p) => ({ ...p, paymentMethods: [...p.paymentMethods], steps: [...p.steps] })),
    dcaConfig: { ...DEFAULT_DCA_CONFIG },
    webhookEvents: [],
  };
}

let appState: AppState = (() => {
  const loaded = readJsonFile<Partial<AppState>>(APP_STATE_FILE, {});
  return {
    adminClaimed: Boolean(loaded.adminClaimed),
    users: Array.isArray(loaded.users) ? loaded.users : [],
    exchanges: Array.isArray(loaded.exchanges) && loaded.exchanges.length > 0 ? loaded.exchanges : defaultAppState().exchanges,
    p2pPlatforms: Array.isArray(loaded.p2pPlatforms) && loaded.p2pPlatforms.length > 0 ? loaded.p2pPlatforms : defaultAppState().p2pPlatforms,
    dcaConfig: loaded.dcaConfig ? { ...DEFAULT_DCA_CONFIG, ...loaded.dcaConfig } : { ...DEFAULT_DCA_CONFIG },
    webhookEvents: Array.isArray(loaded.webhookEvents) ? loaded.webhookEvents : [],
  };
})();

function persistAppState() {
  writeJsonFile(APP_STATE_FILE, appState);
}

// ---- Password & Token Security Helpers ----
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

function safeCompareStrings(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = { ...payload, exp: Date.now() + SESSION_TTL_MS };
  const dataB64 = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(dataB64).digest('base64url');
  return `${dataB64}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [dataB64, sig] = token.split('.');
  if (!dataB64 || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(dataB64).digest('base64url');
  if (!safeCompareStrings(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(dataB64, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed?.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getBearerSession(req: express.Request): SessionPayload | null {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  return verifySessionToken(authHeader.slice(7).trim());
}

function requireAuth(req: express.Request, res: express.Response): SessionPayload | null {
  const session = getBearerSession(req);
  if (!session) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return null;
  }
  return session;
}

function requireAdmin(req: express.Request, res: express.Response): SessionPayload | null {
  const session = requireAuth(req, res);
  if (!session) return null;
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Acesso restrito ao administrador.' });
    return null;
  }
  return session;
}

function sanitizeUser(u: StoredUser) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    status: u.status,
    planType: u.planType,
    expiresAt: u.expiresAt,
    source: u.source,
    hasPassword: Boolean(u.passwordHash),
  };
}

function needsAdminSetup(): boolean {
  if (ENV_ADMIN_PASSWORD.length > 0) return false;
  const hasAdminUser = appState.users.some((u) => u.role === 'admin' && Boolean(u.passwordHash));
  return !appState.adminClaimed && !hasAdminUser;
}

function isSafeHttpsUrl(url: unknown): string {
  const s = String(url || '').trim().slice(0, 300);
  if (!s) return '';
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

// ---- Real-Time Market Data (60s Cache + Fallback) ----
let memoryMarketCache: MarketPayload | null = readJsonFile<MarketPayload | null>(MARKET_CACHE_FILE, null);
let lastFetchTimestamp = memoryMarketCache ? Date.parse(memoryMarketCache.fetchedAt) || 0 : 0;
let inflightRefresh: Promise<MarketPayload> | null = null;
let lastValidTickers: Record<string, TickerReading> = memoryMarketCache?.tickers ? { ...memoryMarketCache.tickers } : {};
let lastValidSuccessTimes: Record<string, string> = {};
for (const d of memoryMarketCache?.diagnostics || []) {
  if (d.lastSuccessAt) lastValidSuccessTimes[d.id] = d.lastSuccessAt;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6500): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MestreDoBitcoinHub/1.0',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function calculateRsi14(closes: number[]): number | null {
  if (closes.length < 15) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= 14; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / 14;
  let avgLoss = losses / 14;
  for (let i = 15; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * 13 + gain) / 14;
    avgLoss = (avgLoss * 13 + loss) / 14;
  }
  if (avgLoss === 0) return 100;
  return Number((100 - 100 / (1 + avgGain / avgLoss)).toFixed(2));
}

function calculateMm200(closes: number[]): number | null {
  if (closes.length < 200) return null;
  return closes.slice(-200).reduce((acc, v) => acc + v, 0) / 200;
}

function safeNum(val: unknown): number | null {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function translateFearGreed(cls: string | undefined): string | null {
  if (!cls) return null;
  const key = cls.toLowerCase();
  if (key.includes('extreme fear')) return 'Medo Extremo';
  if (key.includes('fear')) return 'Medo';
  if (key.includes('neutral')) return 'Neutro';
  if (key.includes('extreme greed')) return 'Ganância Extrema';
  if (key.includes('greed')) return 'Ganância';
  return cls;
}

async function runProvider<T>(
  id: string,
  label: string,
  fn: () => Promise<T>,
  diagnostics: ProviderDiagnostic[]
): Promise<T | null> {
  const start = Date.now();
  try {
    const result = await fn();
    const nowIso = new Date().toISOString();
    lastValidSuccessTimes[id] = nowIso;
    diagnostics.push({
      id,
      label,
      status: 'ok',
      latencyMs: Date.now() - start,
      lastError: null,
      lastSuccessAt: nowIso,
    });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const prevSuccess = lastValidSuccessTimes[id] || null;
    diagnostics.push({
      id,
      label,
      status: prevSuccess ? 'fallback' : 'error',
      latencyMs: Date.now() - start,
      lastError: msg.slice(0, 140),
      lastSuccessAt: prevSuccess,
    });
    return null;
  }
}

async function refreshMarketData(): Promise<MarketPayload> {
  const diagnostics: ProviderDiagnostic[] = [];
  const nowIso = new Date().toISOString();

  const [
    binanceTicker,
    mbTicker,
    foxbitTicker,
    bitsoTicker,
    novadaxTicker,
    coingeckoSimple,
    coingeckoDetails,
    binanceKlines,
    fngData,
  ] = await Promise.all([
    runProvider('binance', 'Binance (BTCBRL)', async () => {
      const d = await fetchJsonWithTimeout('https://api.binance.com/api/v3/ticker/bookTicker?symbol=BTCBRL');
      const bid = safeNum(d?.bidPrice);
      const ask = safeNum(d?.askPrice);
      if (!bid && !ask) throw new Error('Resposta sem bid/ask');
      return { bid, ask, last: bid && ask ? (bid + ask) / 2 : (ask || bid) };
    }, diagnostics),
    runProvider('mercadobitcoin', 'Mercado Bitcoin (BTC-BRL)', async () => {
      const d = await fetchJsonWithTimeout('https://api.mercadobitcoin.net/api/v4/tickers?symbols=BTC-BRL');
      const row = Array.isArray(d) ? d[0] : null;
      const bid = safeNum(row?.buy);
      const ask = safeNum(row?.sell);
      const last = safeNum(row?.last);
      if (!bid && !ask && !last) throw new Error('Resposta vazia');
      return { bid, ask, last: last || ask || bid };
    }, diagnostics),
    runProvider('foxbit', 'Foxbit (btcbrl)', async () => {
      const d = await fetchJsonWithTimeout('https://api.foxbit.com.br/rest/v3/markets/ticker/24hr?market_symbol=btcbrl');
      const row = Array.isArray(d?.data) ? d.data[0] : null;
      const bid = safeNum(row?.best?.bid?.price);
      const ask = safeNum(row?.best?.ask?.price);
      const last = safeNum(row?.last_trade?.price);
      if (!bid && !ask && !last) throw new Error('Resposta vazia');
      return { bid, ask, last: last || ask || bid };
    }, diagnostics),
    runProvider('bitso', 'Bitso (btc_brl)', async () => {
      const d = await fetchJsonWithTimeout('https://api.bitso.com/v3/ticker/?book=btc_brl');
      const p = d?.payload;
      const bid = safeNum(p?.bid);
      const ask = safeNum(p?.ask);
      const last = safeNum(p?.last);
      if (!bid && !ask && !last) throw new Error('Resposta vazia');
      return { bid, ask, last: last || ask || bid };
    }, diagnostics),
    runProvider('novadax', 'NovaDAX (BTC_BRL)', async () => {
      const d = await fetchJsonWithTimeout('https://api.novadax.com/v1/market/ticker?symbol=BTC_BRL');
      const p = d?.data;
      const bid = safeNum(p?.bid);
      const ask = safeNum(p?.ask);
      const last = safeNum(p?.lastPrice);
      if (!bid && !ask && !last) throw new Error('Resposta vazia');
      return { bid, ask, last: last || ask || bid };
    }, diagnostics),
    runProvider('coingecko', 'CoinGecko (BTC/BRL)', async () => {
      const d = await fetchJsonWithTimeout(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=brl,usd&include_24hr_change=true'
      );
      const brl = safeNum(d?.bitcoin?.brl);
      const usd = safeNum(d?.bitcoin?.usd);
      const change24h = Number.isFinite(Number(d?.bitcoin?.brl_24h_change)) ? Number(d.bitcoin.brl_24h_change) : null;
      if (!brl) throw new Error('Cotação BRL ausente');
      return { brl, usd, change24h };
    }, diagnostics),
    runProvider('coingecko_ath', 'CoinGecko (ATH Global)', async () => {
      const d = await fetchJsonWithTimeout(
        'https://api.coingecko.com/api/v3/coins/bitcoin?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false'
      );
      return {
        athUsd: safeNum(d?.market_data?.ath?.usd),
        athBrl: safeNum(d?.market_data?.ath?.brl),
        athChangePctUsd: Number.isFinite(Number(d?.market_data?.ath_change_percentage?.usd))
          ? Number(d.market_data.ath_change_percentage.usd)
          : null,
        currentUsd: safeNum(d?.market_data?.current_price?.usd),
        currentBrl: safeNum(d?.market_data?.current_price?.brl),
      };
    }, diagnostics),
    runProvider('binance_klines', 'Binance (Klines 365d)', async () => {
      const d = await fetchJsonWithTimeout(
        'https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=365',
        8000
      );
      if (!Array.isArray(d) || d.length < 200) throw new Error('Histórico insuficiente');
      return d.map((row: any[]) => ({
        ts: Number(row[0]),
        high: Number(row[2]),
        close: Number(row[4]),
      }));
    }, diagnostics),
    runProvider('fear_greed', 'Alternative.me (Fear & Greed)', async () => {
      const d = await fetchJsonWithTimeout('https://api.alternative.me/fng/?limit=7');
      if (!Array.isArray(d?.data) || d.data.length === 0) throw new Error('Sem leituras');
      return d.data.map((item: any) => ({
        value: Number(item.value),
        classification: String(item.value_classification || ''),
        timestamp: Number(item.timestamp) * 1000,
      }));
    }, diagnostics),
  ]);

  let historyRows: { ts: number; high: number; close: number }[] | null = binanceKlines;
  let historySource = 'Binance BTC/USDT (365 dias)';

  if (!historyRows) {
    const cgHistory = await runProvider('coingecko_history', 'CoinGecko (Fallback 365d)', async () => {
      const d = await fetchJsonWithTimeout(
        'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily',
        8000
      );
      const prices = Array.isArray(d?.prices) ? d.prices : [];
      if (prices.length < 200) throw new Error('Histórico CoinGecko insuficiente');
      return prices.map((p: [number, number]) => ({ ts: Number(p[0]), high: Number(p[1]), close: Number(p[1]) }));
    }, diagnostics);
    if (cgHistory) {
      historyRows = cgHistory;
      historySource = 'CoinGecko BTC/USD (365 dias)';
    }
  }

  const freshTickers: Record<string, TickerReading> = {};
  const registerTicker = (
    key: string,
    name: string,
    reading: { bid: number | null; ask: number | null; last: number | null } | null,
    sourceLabel: string
  ) => {
    if (reading && (reading.ask || reading.last || reading.bid)) {
      const entry: TickerReading = { key, name, bid: reading.bid, ask: reading.ask, last: reading.last, source: sourceLabel, updatedAt: nowIso };
      freshTickers[key] = entry;
      lastValidTickers[key] = entry;
    } else if (lastValidTickers[key]) {
      freshTickers[key] = { ...lastValidTickers[key], source: `${lastValidTickers[key].source} (última leitura)` };
    }
  };

  registerTicker('binance', 'Binance', binanceTicker, 'API Binance');
  registerTicker('mercadobitcoin', 'Mercado Bitcoin', mbTicker, 'API Mercado Bitcoin');
  registerTicker('foxbit', 'Foxbit', foxbitTicker, 'API Foxbit');
  registerTicker('bitso', 'Bitso', bitsoTicker, 'API Bitso');
  registerTicker('novadax', 'NovaDAX', novadaxTicker, 'API NovaDAX');

  if (coingeckoSimple?.brl) {
    registerTicker('coingecko', 'CoinGecko (Referência)', { bid: coingeckoSimple.brl, ask: coingeckoSimple.brl, last: coingeckoSimple.brl }, 'API CoinGecko');
  } else if (lastValidTickers.coingecko) {
    freshTickers.coingecko = lastValidTickers.coingecko;
  }

  const spotCandidates = [
    freshTickers.binance?.last,
    freshTickers.mercadobitcoin?.last,
    freshTickers.bitso?.last,
    freshTickers.foxbit?.last,
    coingeckoSimple?.brl,
    coingeckoDetails?.currentBrl,
    memoryMarketCache?.spotBrl,
  ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);

  const spotBrl = spotCandidates.length > 0 ? spotCandidates[0] : null;
  const latestCloseUsd = historyRows && historyRows.length > 0 ? historyRows[historyRows.length - 1].close : null;
  const spotUsd = coingeckoSimple?.usd || coingeckoDetails?.currentUsd || latestCloseUsd || memoryMarketCache?.spotUsd || null;

  let mm200Usd: number | null = memoryMarketCache?.indicators.mm200Usd ?? null;
  let mayerMultiple: number | null = memoryMarketCache?.indicators.mayerMultiple ?? null;
  let rsi14: number | null = memoryMarketCache?.indicators.rsi14 ?? null;
  let athUsd: number | null = coingeckoDetails?.athUsd || memoryMarketCache?.athUsd || null;
  let athBrl: number | null = coingeckoDetails?.athBrl || memoryMarketCache?.athBrl || null;
  let athDrawdownPct: number | null = memoryMarketCache?.indicators.athDrawdownPct ?? null;
  let candlesCount = memoryMarketCache?.indicators.candlesCount ?? 0;
  let history7d: DcaDailyPoint[] = memoryMarketCache?.history7d || [];

  const fngList = Array.isArray(fngData) ? fngData : [];
  const fngCurrent = fngList.length > 0 ? fngList[0] : null;

  if (historyRows && historyRows.length >= 200) {
    const closes = historyRows.map((r) => r.close);
    const maxHigh365 = Math.max(...historyRows.map((r) => r.high));
    if (!athUsd || maxHigh365 > athUsd) athUsd = Math.max(athUsd || 0, maxHigh365);
    const priceForCalc = spotUsd || closes[closes.length - 1];
    mm200Usd = calculateMm200(closes);
    mayerMultiple = mm200Usd ? Number((priceForCalc / mm200Usd).toFixed(3)) : null;
    rsi14 = calculateRsi14(closes);
    if (athUsd && athUsd > 0) athDrawdownPct = Number((((priceForCalc - athUsd) / athUsd) * 100).toFixed(2));
    candlesCount = historyRows.length;

    const points: DcaDailyPoint[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const endIdx = historyRows.length - offset;
      if (endIdx < 200) continue;
      const sliceCloses = closes.slice(0, endIdx);
      const dayPrice = offset === 0 && spotUsd ? spotUsd : sliceCloses[sliceCloses.length - 1];
      const dayMm200 = calculateMm200(sliceCloses);
      const dayRsi = calculateRsi14(sliceCloses);
      const dayMayer = dayMm200 ? Number((dayPrice / dayMm200).toFixed(3)) : 1;
      const dayAth = Math.max(athUsd || 0, ...historyRows.slice(0, endIdx).map((r) => r.high));
      const dayDd = dayAth > 0 ? Number((((dayPrice - dayAth) / dayAth) * 100).toFixed(2)) : 0;
      const fngItem = fngList[offset] || fngList[fngList.length - 1] || null;
      points.push({
        date: new Date(historyRows[endIdx - 1].ts).toISOString().slice(0, 10),
        priceUsd: dayPrice,
        mayer: dayMayer,
        rsi14: dayRsi ?? 50,
        drawdownPct: dayDd,
        fearGreed: fngItem ? fngItem.value : (memoryMarketCache?.indicators.fearGreedValue ?? 50),
      });
    }
    if (points.length > 0) history7d = points;
  } else if (coingeckoDetails?.athChangePctUsd != null) {
    athDrawdownPct = Number(coingeckoDetails.athChangePctUsd.toFixed(2));
  }

  const payload: MarketPayload = {
    fetchedAt: nowIso,
    cacheExpiresAt: new Date(Date.now() + CACHE_TTL_MS).toISOString(),
    fromCache: false,
    spotBrl,
    spotUsd,
    change24hPct: coingeckoSimple?.change24h ?? memoryMarketCache?.change24hPct ?? null,
    athUsd,
    athBrl,
    tickers: freshTickers,
    indicators: {
      mayerMultiple,
      mm200Usd: mm200Usd ? Number(mm200Usd.toFixed(2)) : null,
      rsi14,
      athDrawdownPct,
      fearGreedValue: fngCurrent?.value ?? memoryMarketCache?.indicators.fearGreedValue ?? null,
      fearGreedLabel: fngCurrent ? translateFearGreed(fngCurrent.classification) : memoryMarketCache?.indicators.fearGreedLabel ?? null,
      historySource: historyRows ? historySource : (memoryMarketCache?.indicators.historySource || 'Aguardando API'),
      candlesCount,
    },
    history7d,
    diagnostics,
  };

  memoryMarketCache = payload;
  lastFetchTimestamp = Date.now();
  writeJsonFile(MARKET_CACHE_FILE, payload);
  return payload;
}

async function getMarketData(force = false): Promise<MarketPayload> {
  const isFresh = memoryMarketCache && Date.now() - lastFetchTimestamp < CACHE_TTL_MS;
  if (!force && isFresh && memoryMarketCache) return { ...memoryMarketCache, fromCache: true };
  if (!inflightRefresh) {
    inflightRefresh = refreshMarketData().finally(() => {
      inflightRefresh = null;
    });
  }
  return inflightRefresh;
}

function parseWebhookPayload(body: any) {
  if (body?.event && body?.data?.buyer?.email) {
    const ev = String(body.event).toUpperCase();
    const email = String(body.data.buyer.email).trim().toLowerCase();
    const name = String(body.data.buyer.name || '').trim();
    const productName = String(body.data.product?.name || '').toLowerCase();
    const planType: 'annual' | 'lifetime' = productName.includes('vital') || productName.includes('lifetime') ? 'lifetime' : 'annual';
    if (ev.includes('APPROVED') || ev.includes('COMPLETE')) return { platform: 'hotmart' as const, action: 'grant' as const, email, name, planType, rawEvent: ev };
    if (ev.includes('REFUND') || ev.includes('CHARGEBACK') || ev.includes('CANCEL')) return { platform: 'hotmart' as const, action: 'revoke' as const, email, name, planType, rawEvent: ev };
    return { platform: 'hotmart' as const, action: 'ignored' as const, email, name, planType, rawEvent: ev };
  }
  if (body?.order_status && body?.Customer?.email) {
    const ev = String(body.order_status).toLowerCase();
    const email = String(body.Customer.email).trim().toLowerCase();
    const name = String(body.Customer.full_name || body.Customer.first_name || '').trim();
    const productName = String(body.Product?.product_name || '').toLowerCase();
    const planType: 'annual' | 'lifetime' = productName.includes('vital') || productName.includes('lifetime') ? 'lifetime' : 'annual';
    if (ev === 'paid' || ev === 'approved') return { platform: 'kiwify' as const, action: 'grant' as const, email, name, planType, rawEvent: ev };
    if (ev === 'refunded' || ev === 'chargedback' || ev === 'canceled') return { platform: 'kiwify' as const, action: 'revoke' as const, email, name, planType, rawEvent: ev };
    return { platform: 'kiwify' as const, action: 'ignored' as const, email, name, planType, rawEvent: ev };
  }
  if ((body?.currentStatus || body?.status) && (body?.client?.email || body?.customer?.email)) {
    const ev = String(body.currentStatus || body.status).toLowerCase();
    const email = String(body.client?.email || body.customer?.email).trim().toLowerCase();
    const name = String(body.client?.name || body.customer?.name || '').trim();
    const productName = String(body.product?.name || '').toLowerCase();
    const planType: 'annual' | 'lifetime' = productName.includes('vital') || productName.includes('lifetime') ? 'lifetime' : 'annual';
    if (ev === 'paid' || ev === 'approved' || ev === 'completed') return { platform: 'greenn' as const, action: 'grant' as const, email, name, planType, rawEvent: ev };
    if (ev === 'refunded' || ev === 'chargeback' || ev === 'canceled' || ev === 'expired') return { platform: 'greenn' as const, action: 'revoke' as const, email, name, planType, rawEvent: ev };
    return { platform: 'greenn' as const, action: 'ignored' as const, email, name, planType, rawEvent: ev };
  }
  const email = String(body?.email || '').trim().toLowerCase();
  const ev = String(body?.event || body?.status || 'unknown').toLowerCase();
  const action = ev.includes('approve') || ev.includes('paid') || ev.includes('active')
    ? ('grant' as const)
    : ev.includes('refund') || ev.includes('revoke') || ev.includes('cancel') || ev.includes('chargeback')
    ? ('revoke' as const)
    : ('ignored' as const);
  const planType: 'annual' | 'lifetime' = String(body?.plan_type || body?.planType || '').toLowerCase().includes('life') ? 'lifetime' : 'annual';
  return { platform: 'unknown' as const, action, email, name: String(body?.name || '').trim(), planType, rawEvent: ev };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  getMarketData(false).catch(() => {});

  // ---- Auth Endpoints (No Firebase) ----
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      needsSetup: needsAdminSetup(),
      suggestedEmail: ENV_ADMIN_EMAIL,
    });
  });

  // One-time first-run admin setup (locks permanently once claimed or if ADMIN_PASSWORD env is set)
  app.post('/api/auth/setup', (req, res) => {
    if (!needsAdminSetup()) {
      res.status(403).json({ error: 'A configuração inicial já foi concluída.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || 'Administrador').trim().slice(0, 120);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'A senha precisa ter pelo menos 6 caracteres.' });
      return;
    }

    const adminUser: StoredUser = {
      id: crypto.randomUUID(),
      email,
      name,
      passwordHash: hashPassword(password),
      role: 'admin',
      status: 'active',
      planType: 'lifetime',
      expiresAt: '2099-12-31',
      source: 'manual',
      updatedAt: new Date().toISOString(),
    };

    appState.users = [adminUser, ...appState.users.filter((u) => u.email !== email)];
    appState.adminClaimed = true;
    persistAppState();

    const token = signSessionToken({
      uid: adminUser.id,
      email: adminUser.email,
      name: adminUser.name,
      role: 'admin',
      planType: 'lifetime',
      expiresAt: adminUser.expiresAt,
    });

    res.status(201).json({
      token,
      user: {
        id: adminUser.id,
        email: adminUser.email,
        name: adminUser.name,
        role: adminUser.role,
        planType: adminUser.planType,
        expiresAt: adminUser.expiresAt,
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({ error: 'Preencha e-mail e senha.' });
      return;
    }

    // ENV override admin check
    if (ENV_ADMIN_PASSWORD.length > 0 && email === ENV_ADMIN_EMAIL && safeCompareStrings(password, ENV_ADMIN_PASSWORD)) {
      const token = signSessionToken({
        uid: 'env-admin',
        email: ENV_ADMIN_EMAIL,
        name: 'Administrador',
        role: 'admin',
        planType: 'lifetime',
        expiresAt: '2099-12-31',
      });
      res.json({
        token,
        user: {
          id: 'env-admin',
          email: ENV_ADMIN_EMAIL,
          name: 'Administrador',
          role: 'admin',
          planType: 'lifetime',
          expiresAt: '2099-12-31',
        },
      });
      return;
    }

    const user = appState.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      return;
    }

    if (user.role !== 'admin') {
      const isLifetime = user.planType === 'lifetime';
      const expMs = Date.parse(user.expiresAt);
      const isNotExpired = isLifetime || Number.isNaN(expMs) || expMs >= Date.now() - 86_400_000;
      if (user.status !== 'active' || !isNotExpired) {
        res.status(403).json({
          code: 'expired',
          error: 'Seu acesso expirou ou está desativado.',
        });
        return;
      }
    }

    const token = signSessionToken({
      uid: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      planType: user.planType,
      expiresAt: user.expiresAt,
    });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        planType: user.planType,
        expiresAt: user.expiresAt,
      },
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    res.json({
      user: {
        id: session.uid,
        email: session.email,
        name: session.name,
        role: session.role,
        planType: session.planType,
        expiresAt: session.expiresAt,
      },
    });
  });

  // ---- Public Real-Time Market Data ----
  app.get('/api/market-data', async (req, res) => {
    try {
      const data = await getMarketData(req.query.refresh === '1');
      res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
      res.json(data);
    } catch {
      if (memoryMarketCache) res.json({ ...memoryMarketCache, fromCache: true });
      else res.status(503).json({ error: 'Dados de mercado temporariamente indisponíveis.' });
    }
  });

  // ---- Authenticated App Config ----
  app.get('/api/app-config', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    res.json({
      exchanges: [...appState.exchanges].sort((a, b) => a.order - b.order),
      p2pPlatforms: [...appState.p2pPlatforms].sort((a, b) => a.order - b.order),
      dcaConfig: appState.dcaConfig,
    });
  });

  // ---- Admin Protected Endpoints ----
  app.put('/api/admin/exchanges', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const list = Array.isArray(req.body?.exchanges) ? req.body.exchanges : null;
    if (!list || list.length === 0 || list.length > 50) {
      res.status(400).json({ error: 'Lista de corretoras inválida.' });
      return;
    }
    const validKeys = new Set(['binance', 'mercadobitcoin', 'foxbit', 'bitso', 'novadax', 'coingecko']);
    appState.exchanges = list.map((raw: any, i: number): ExchangeConfig => ({
      id: String(raw.id || `ex_${i}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64),
      name: String(raw.name || 'Corretora').trim().slice(0, 60),
      tickerKey: validKeys.has(raw.tickerKey) ? raw.tickerKey : 'binance',
      makerFeePct: Math.max(0, Math.min(25, Number(raw.makerFeePct) || 0)),
      takerFeePct: Math.max(0, Math.min(25, Number(raw.takerFeePct) || 0)),
      spreadEstimatePct: Math.max(0, Math.min(25, Number(raw.spreadEstimatePct) || 0)),
      withdrawFeeBtc: Math.max(0, Math.min(0.05, Number(raw.withdrawFeeBtc) || 0)),
      withdrawFeeBrlFixed: Math.max(0, Math.min(1000, Number(raw.withdrawFeeBrlFixed) || 0)),
      supportsLightning: Boolean(raw.supportsLightning),
      lightningFeeSats: Math.max(0, Math.min(100000, Math.round(Number(raw.lightningFeeSats) || 0))),
      depositMethod: String(raw.depositMethod || 'Pix').trim().slice(0, 40),
      signupUrl: isSafeHttpsUrl(raw.signupUrl),
      notes: String(raw.notes || '').trim().slice(0, 240),
      active: Boolean(raw.active),
      order: Math.max(0, Math.min(1000, Math.round(Number(raw.order) || i + 1))),
    }));
    persistAppState();
    res.json({ ok: true, exchanges: appState.exchanges });
  });

  app.put('/api/admin/p2p', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const list = Array.isArray(req.body?.p2pPlatforms) ? req.body.p2pPlatforms : null;
    if (!list || list.length > 50) {
      res.status(400).json({ error: 'Lista P2P inválida.' });
      return;
    }
    appState.p2pPlatforms = list.map((raw: any, i: number): P2PPlatform => ({
      id: String(raw.id || `p2p_${Date.now()}_${i}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64),
      name: String(raw.name || 'Plataforma P2P').trim().slice(0, 60),
      profileTag: String(raw.profileTag || '').trim().slice(0, 60),
      privacyLevel: Math.max(1, Math.min(5, Math.round(Number(raw.privacyLevel) || 3))),
      spreadPct: Math.max(-5, Math.min(35, Number(raw.spreadPct) || 0)),
      complexity: raw.complexity === 'Fácil' || raw.complexity === 'Avançado' ? raw.complexity : 'Médio',
      acceptsPix: Boolean(raw.acceptsPix),
      noKyc: Boolean(raw.noKyc),
      beginnerFriendly: Boolean(raw.beginnerFriendly),
      paymentMethods: Array.isArray(raw.paymentMethods) ? raw.paymentMethods.map((m: unknown) => String(m).trim().slice(0, 40)).filter(Boolean).slice(0, 10) : [],
      steps: Array.isArray(raw.steps) ? raw.steps.map((s: unknown) => String(s).trim().slice(0, 260)).filter(Boolean).slice(0, 6) : [],
      officialUrl: isSafeHttpsUrl(raw.officialUrl),
      active: Boolean(raw.active),
      order: Math.max(0, Math.min(1000, Math.round(Number(raw.order) || i + 1))),
    }));
    persistAppState();
    res.json({ ok: true, p2pPlatforms: appState.p2pPlatforms });
  });

  app.put('/api/admin/dca-config', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const raw = req.body?.dcaConfig || {};
    appState.dcaConfig = {
      weightMayer: Math.max(0, Math.min(100, Number(raw.weightMayer ?? 35))),
      weightRsi: Math.max(0, Math.min(100, Number(raw.weightRsi ?? 25))),
      weightDrawdown: Math.max(0, Math.min(100, Number(raw.weightDrawdown ?? 25))),
      weightFearGreed: Math.max(0, Math.min(100, Number(raw.weightFearGreed ?? 15))),
      zone1Label: String(raw.zone1Label || DEFAULT_DCA_CONFIG.zone1Label).trim().slice(0, 60),
      zone1Mult: Math.max(0, Math.min(10, Number(raw.zone1Mult ?? 0.5))),
      zone2Label: String(raw.zone2Label || DEFAULT_DCA_CONFIG.zone2Label).trim().slice(0, 60),
      zone2Mult: Math.max(0, Math.min(10, Number(raw.zone2Mult ?? 1))),
      zone3Label: String(raw.zone3Label || DEFAULT_DCA_CONFIG.zone3Label).trim().slice(0, 60),
      zone3Mult: Math.max(0, Math.min(10, Number(raw.zone3Mult ?? 1.5))),
      zone4Label: String(raw.zone4Label || DEFAULT_DCA_CONFIG.zone4Label).trim().slice(0, 60),
      zone4Mult: Math.max(0, Math.min(10, Number(raw.zone4Mult ?? 2))),
      zone4MultMax: Math.max(0, Math.min(10, Number(raw.zone4MultMax ?? 3))),
      weeklyMessage: String(raw.weeklyMessage || '').trim().slice(0, 400),
      weeklyMessageAuthor: String(raw.weeklyMessageAuthor || DEFAULT_DCA_CONFIG.weeklyMessageAuthor).trim().slice(0, 60),
    };
    persistAppState();
    res.json({ ok: true, dcaConfig: appState.dcaConfig });
  });

  app.get('/api/admin/users', (req, res) => {
    if (!requireAdmin(req, res)) return;
    res.json({ users: appState.users.map(sanitizeUser) });
  });

  app.post('/api/admin/users', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim().slice(0, 120);
    const password = String(req.body?.password || '');
    const planType: 'annual' | 'lifetime' = req.body?.planType === 'lifetime' ? 'lifetime' : 'annual';
    const role: 'admin' | 'student' = req.body?.role === 'admin' ? 'admin' : 'student';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'E-mail inválido.' });
      return;
    }

    const existing = appState.users.find((u) => u.email === email);
    if (!existing && password.length < 6) {
      res.status(400).json({ error: 'Defina uma senha com pelo menos 6 caracteres.' });
      return;
    }

    const expiresAt = planType === 'lifetime'
      ? '2099-12-31'
      : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    if (existing) {
      existing.name = name || existing.name;
      existing.status = 'active';
      existing.planType = planType;
      existing.role = existing.role === 'admin' ? 'admin' : role;
      existing.expiresAt = expiresAt;
      if (password.length >= 6) existing.passwordHash = hashPassword(password);
      existing.updatedAt = new Date().toISOString();
      persistAppState();
      res.json({ ok: true, user: sanitizeUser(existing) });
      return;
    }

    const newUser: StoredUser = {
      id: crypto.randomUUID(),
      email,
      name,
      passwordHash: hashPassword(password),
      role,
      status: 'active',
      planType,
      expiresAt,
      source: 'manual',
      updatedAt: new Date().toISOString(),
    };
    appState.users.push(newUser);
    persistAppState();
    res.status(201).json({ ok: true, user: sanitizeUser(newUser) });
  });

  app.patch('/api/admin/users/:id', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const target = appState.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (req.body?.status === 'active' || req.body?.status === 'expired') {
      target.status = req.body.status;
    }
    if (req.body?.extendYear === true) {
      const baseMs = Math.max(Date.now(), Date.parse(target.expiresAt) || 0);
      target.expiresAt = new Date(baseMs + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      target.status = 'active';
    }
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 6) {
      target.passwordHash = hashPassword(req.body.newPassword);
    }
    target.updatedAt = new Date().toISOString();
    persistAppState();
    res.json({ ok: true, user: sanitizeUser(target) });
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    const session = requireAdmin(req, res);
    if (!session) return;
    if (req.params.id === session.uid) {
      res.status(400).json({ error: 'Você não pode excluir sua própria conta de administrador.' });
      return;
    }
    appState.users = appState.users.filter((u) => u.id !== req.params.id);
    persistAppState();
    res.json({ ok: true });
  });

  // ---- Webhook Endpoint (Hotmart / Kiwify / Greenn) ----
  app.post('/api/webhook/purchase', (req, res) => {
    const configuredSecret = (process.env.WEBHOOK_SECRET || '').trim();
    if (!configuredSecret) {
      res.status(503).json({ error: 'WEBHOOK_SECRET não configurado nas variáveis do servidor.' });
      return;
    }
    const headerSecret =
      String(req.headers['x-webhook-secret'] || '') ||
      String(req.headers['x-hotmart-hottok'] || '') ||
      (String(req.headers.authorization || '').startsWith('Bearer ')
        ? String(req.headers.authorization).slice(7).trim()
        : '');
    const providedSecret = headerSecret || (typeof req.query.token === 'string' ? req.query.token : '');
    if (!safeCompareStrings(providedSecret, configuredSecret)) {
      res.status(401).json({ error: 'Token de webhook inválido.' });
      return;
    }

    const parsed = parseWebhookPayload(req.body);
    if (!parsed.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsed.email)) {
      res.status(400).json({ error: 'Payload sem e-mail válido.' });
      return;
    }

    const record: WebhookEventRecord = {
      id: crypto.randomUUID(),
      receivedAt: new Date().toISOString(),
      platform: parsed.platform,
      action: parsed.action,
      email: parsed.email,
      name: parsed.name.slice(0, 120),
      planType: parsed.planType,
      rawEvent: parsed.rawEvent.slice(0, 80),
      synced: false,
    };

    // Update student record automatically when user exists
    const existing = appState.users.find((u) => u.email === parsed.email);
    const expiresAt = parsed.planType === 'lifetime'
      ? '2099-12-31'
      : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    if (existing && (parsed.action === 'grant' || parsed.action === 'revoke')) {
      existing.status = parsed.action === 'grant' ? 'active' : 'expired';
      existing.planType = parsed.planType;
      existing.expiresAt = expiresAt;
      existing.source = parsed.platform === 'unknown' ? 'manual' : parsed.platform;
      existing.updatedAt = new Date().toISOString();
      record.synced = true;
    }

    appState.webhookEvents = [record, ...appState.webhookEvents].slice(0, 500);
    persistAppState();
    res.json({ received: true, id: record.id, action: record.action, synced: record.synced });
  });

  app.get('/api/admin/webhook-events', (req, res) => {
    if (!requireAdmin(req, res)) return;
    res.json({
      secretConfigured: Boolean((process.env.WEBHOOK_SECRET || '').trim()),
      events: appState.webhookEvents,
      diagnostics: memoryMarketCache?.diagnostics || [],
      lastMarketUpdate: memoryMarketCache?.fetchedAt || null,
    });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Rota não encontrada.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mestre do Bitcoin Hub running on http://localhost:${PORT}`);
  });
}

startServer();
